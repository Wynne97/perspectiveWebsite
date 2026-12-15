// Search keys for organizations and brands (Dec 14, 2026). Mirrors
// functions/organizations/search_keys.py in the app repo: prefixes (3
// letters on) of every word and of the words run together, at most 80.
// A search looks up normalize(what was typed) with array-contains.
(function () {
    const MAX_KEYS = 80, MAX_LEN = 30;
    const words = (s) => (String(s || '').toLowerCase().match(/[a-z0-9]+/g) || []);
    const normalize = (s) => words(s).join('').slice(0, MAX_LEN);
    const prefixes = (w) => {
        w = w.slice(0, MAX_LEN);
        if (w.length < 3) return w ? [w] : [];
        const out = [];
        for (let n = 3; n <= w.length; n++) out.push(w.slice(0, n));
        return out;
    };
    function searchKeys(...names) {
        const out = [], seen = new Set();
        const add = (k) => { if (k && !seen.has(k) && out.length < MAX_KEYS) { seen.add(k); out.push(k); } };
        for (const name of names) {
            const ws = words(name);
            if (!ws.length) continue;
            prefixes(ws.join('')).forEach(add);
            ws.forEach(w => prefixes(w).forEach(add));
        }
        return out;
    }
    const api = { normalize, searchKeys };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.OrgSearch = api;
})();
