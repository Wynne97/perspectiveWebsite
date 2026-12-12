// Settings > Billing. Read live from Stripe through org_billing
// (functions/payment/org_billing.py); changing the card and cancelling
// happen on Stripe's billing page.
(function () {
    const { $, esc } = Dash;
    const PAY = window.ORG_PAYMENTS || {};
    const PRICE = PAY.price || '$99.99 a year';
    const PAYMENTS_ON = !!PAY.publishableKey && !!window.Stripe;
    const BRANDS = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex', discover: 'Discover',
                     diners: 'Diners', jcb: 'JCB', unionpay: 'UnionPay' };
    const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('en-US',
        { month: 'long', day: 'numeric', year: 'numeric' }) : '';
    const fmtMoney = (n, cur) => (cur === 'USD' || !cur ? '$' : cur + ' ') +
        (Number.isInteger(n) ? n : n.toFixed(2));
    let stripe = null, card = null;

    function billingLine(label, value) {
        return '<div class="row-line"><span>' + esc(label) + '</span><b>' + value + '</b></div>';
    }

    // Shows the card form (Billing) and the prompt (Overview) when the
    // membership isn't paid: never paid, free pilot, ended or failed.
    function showPay(org, reason) {
        const live = org.status === 'approved';
        const name = org.organizationName || 'your organization';
        $('payPanel').style.display = reason ? 'block' : 'none';
        $('payPrompt').style.display = reason ? 'block' : 'none';
        Dash.payReason = reason;
        if (!reason) return;
        const copy = {
            unpaid: ['Pay for your membership', name + ' goes live as soon as your payment goes through.'],
            pilot: ['Start your membership', name + ' is free during our pilot. You can start your membership any time.'],
            ended: ['Restart your membership', 'Your membership has ended. Pay to keep ' + name + ' going.'],
            failed: ['Update your payment', 'Your last payment didn\'t go through. Pay with a card that works to keep ' + name + ' live.'],
        }[reason];
        $('payTitle').textContent = copy[0];
        $('payHint').textContent = copy[1];
        $('promptTitle').textContent = copy[0];
        $('promptText').textContent = copy[1];
        $('promptBtn').textContent = live && reason === 'pilot' ? 'See billing' : 'Pay now';
        $('payPrice').textContent = PRICE;
        $('payBtn').textContent = 'Pay ' + PRICE.split(' ')[0];
        $('payForm').style.display = PAYMENTS_ON ? 'block' : 'none';
        $('payOff').style.display = PAYMENTS_ON ? 'none' : 'block';
    }

    function portal(on) {
        $('portalActions').style.display = on ? 'flex' : 'none';
        $('portalNote').style.display = on ? 'block' : 'none';
    }

    async function loadBilling(ctx) {
        const org = ctx.org;
        const sub = org.subscription || {};
        showPay(org, null);
        if (sub.status === 'free') {
            $('planBox').innerHTML = '<p class="hint" style="margin:0">Free during our pilot.</p>';
            $('cardBox').innerHTML = '<p class="hint" style="margin:0">No card on file.</p>';
            $('receiptBox').innerHTML = '<p class="hint" style="margin:0">No receipts yet.</p>';
            $('gBilling').textContent = 'Free pilot';
            portal(false);
            if (!org.stripeCustomerId) showPay(org, 'pilot');
            return;
        }
        if (!org.stripeCustomerId) {
            $('planBox').innerHTML = '<p class="hint" style="margin:0">Not paid yet. Your organization goes live as soon as your payment goes through.</p>';
            $('cardBox').innerHTML = '<p class="hint" style="margin:0">No card on file yet.</p>';
            $('receiptBox').innerHTML = '<p class="hint" style="margin:0">No receipts yet.</p>';
            $('gBilling').textContent = 'Not paid yet';
            portal(false);
            showPay(org, 'unpaid');
            return;
        }
        try {
            const b = await ctx.data.callBilling(org.id, 'summary');
            const m = b.membership;
            if (m) {
                const price = fmtMoney(m.amount, m.currency) + ' a ' + (m.interval || 'year');
                let status, renew;
                if (m.status === 'active' || m.status === 'trialing') {
                    status = m.cancelAtPeriodEnd ? 'Cancelled, still live' : 'Active';
                    renew = m.cancelAtPeriodEnd ? ['Live until', fmtDate(m.renewsOn)] : ['Renews on', fmtDate(m.renewsOn)];
                } else if (m.status === 'past_due' || m.status === 'unpaid') {
                    status = 'Payment didn\'t go through';
                    renew = ['What to do', 'Update your card below'];
                } else if (m.status === 'canceled') {
                    status = 'Ended';
                    renew = null;
                } else {
                    status = 'Payment not finished';
                    renew = null;
                }
                $('planBox').innerHTML = billingLine('Plan', 'iPerspective for organizations') +
                    billingLine('Price', esc(price)) + billingLine('Status', esc(status)) +
                    (renew && renew[1] ? billingLine(renew[0], esc(renew[1])) : '');
                $('gBilling').textContent = renew && m.status === 'active' && !m.cancelAtPeriodEnd
                    ? 'Renews ' + fmtDate(m.renewsOn) : status;
                $('cancelPanel').style.display = (m.status === 'active' || m.status === 'trialing') && !m.cancelAtPeriodEnd
                    ? 'block' : 'none';
            } else {
                $('planBox').innerHTML = '<p class="hint" style="margin:0">No membership yet.</p>';
                $('gBilling').textContent = 'Not paid yet';
            }
            const st = m ? m.status : '';
            showPay(org, st === 'active' || st === 'trialing' ? null
                : st === 'canceled' ? 'ended'
                : st === 'past_due' || st === 'unpaid' ? 'failed'
                : 'unpaid');
            const c = b.card;
            $('cardBox').innerHTML = c
                ? '<div class="card-line"><span class="card-brand">' + esc(BRANDS[c.brand] || c.brand) + '</span>' +
                  '<div><b>Ending in ' + esc(c.last4) + '</b><div class="form-note" style="margin:2px 0 0">Expires ' +
                  esc(String(c.expMonth).padStart(2, '0')) + '/' + esc(String(c.expYear).slice(-2)) + '</div></div></div>'
                : '<p class="hint" style="margin:0">No card on file.</p>';
            $('changeCard').textContent = c ? 'Change card' : 'Add a card';
            portal(true);
            const rs = b.receipts || [];
            $('receiptBox').innerHTML = rs.length
                ? rs.map(r => '<div class="row-line"><span>' + esc(fmtDate(r.date)) + '</span><b>' +
                    esc(fmtMoney(r.amount, r.currency)) + (r.status === 'paid' ? '' : ' · ' + esc(r.status)) +
                    (r.url ? ' · <a href="' + esc(r.url) + '" target="_blank" rel="noopener">View</a>' : '') +
                    '</b></div>').join('')
                : '<p class="hint" style="margin:0">No receipts yet.</p>';
        } catch (e) {
            $('planBox').innerHTML = '<p class="hint" style="margin:0">Billing couldn\'t be loaded. Try again in a moment.</p>';
            $('cardBox').innerHTML = '';
            $('receiptBox').innerHTML = '';
            $('gBilling').textContent = 'See billing';
            portal(false);
        }
    }

    // Pays through create_subscription_payment (the same function as sign-up).
    async function pay(ctx) {
        if (!PAYMENTS_ON) return;
        const btn = $('payBtn'), label = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Paying…';
        try {
            const org = ctx.org, user = ctx.user;
            const pm = await stripe.createPaymentMethod({
                type: 'card', card,
                billing_details: { email: user.email || undefined, name: org.organizationName || undefined },
            });
            if (pm.error) throw new Error(pm.error.message);
            const result = await ctx.data.createSubscription({ paymentMethodId: pm.paymentMethod.id, organizationId: org.id,
                organizationName: org.organizationName || '', email: user.email || '' });
            if (result.requiresAction && result.clientSecret) {
                const r = await stripe.confirmCardPayment(result.clientSecret);
                if (r.error) throw new Error(r.error.message);
            }
            // Re-read the org: the function marks it paid and live.
            await ctx.refresh();
            Dash.showOk('Payment received. Thank you. ' + (ctx.org.organizationName || 'Your organization') + ' is live.');
        } catch (e) {
            Dash.showError(e.message || 'Payment could not be completed. Try again.');
        } finally {
            btn.disabled = false;
            btn.textContent = label;
        }
    }

    async function openPortal(ctx, btn) {
        const label = btn.textContent;
        btn.textContent = 'Opening…';
        try {
            const { url } = await ctx.data.callBilling(ctx.org.id, 'portal');
            location.href = url;
        } catch (e) {
            Dash.showError(e.message || 'Billing is unavailable right now.');
            btn.textContent = label;
        }
    }

    Dash.section({
        id: 'billing',
        init(ctx) {
            if (PAYMENTS_ON) {
                stripe = Stripe(PAY.publishableKey);
                card = stripe.elements().create('card', {
                    style: { base: { fontSize: '16px', fontFamily: 'Inter, sans-serif', color: '#1a1a1a' } },
                });
                card.mount('#cardElement');
            }
            $('payBtn').addEventListener('click', () => pay(ctx));
            $('changeCard').addEventListener('click', () => openPortal(ctx, $('changeCard')));
            $('cancelLink').addEventListener('click', () => openPortal(ctx, $('cancelLink')));
        },
        load: loadBilling,
    });
})();
