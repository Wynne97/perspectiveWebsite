// Stripe settings for the organization pages (organizations-join.html and
// organizations-dashboard.html). One place to change them.
//
// publishableKey: Stripe Dashboard > Developers > API keys. pk_test_... while
// testing in the sandbox, pk_live_... for real payments. It's meant to be in
// a web page (it can't charge anything on its own). Never put the secret key
// (sk_...) here.
// Empty = payments off: sign-up is free (pilot) and the dashboard says so.
window.ORG_PAYMENTS = {
    publishableKey: 'pk_test_51QrNtnFRKLw5ArzF32My4O9uLi4oAN0cBvDsKQr6eLNGpgPH3HovBv5w28PPhQzBhrC1i7PWonSdDlHXPIGCsNxI00QGwQmJfl',
    subscriptionUrl: 'https://us-central1-iperspective-app.cloudfunctions.net/create_subscription_payment',
    billingUrl: 'https://us-central1-iperspective-app.cloudfunctions.net/org_billing',
    decideMemberUrl: 'https://us-central1-iperspective-app.cloudfunctions.net/decide_member',
    // Must match the Stripe price behind ANNUAL_PRICE_ID.
    price: '$99.99 a year',
};
