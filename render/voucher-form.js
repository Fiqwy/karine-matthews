// ============================================================
// KARINE S. MATTHEWS — THE GIFT VOUCHER FORM
// Makes the voucher card and its order button respond. Used by the homepage and by the
// gift voucher page, so the message it writes is the same on both.
// ============================================================
import { voucherChoices, voucherView, voucherValidity } from './home.js';
import { applyOps } from './dom.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// ---- GIFT VOUCHERS: the card and the button follow what is chosen and typed ----
export function wireVouchers(content) {
  const all = voucherChoices(content);
  if (!all.length || !$('#voucherForm')) return;
  applyOps([voucherValidity(content, new Date())]);

  const wrap = $('#voucherOptions');
  const customField = $('#voucherCustomField');
  const customInput = $('#voucherAmountInput');
  const forInput = $('#voucherFor');
  const fromInput = $('#voucherFrom');

  function chosen() {
    const sel = wrap.querySelector('input[name="voucher"]:checked');
    return all.find(o => o.id === (sel && sel.value)) || all[0];
  }
  const note = $('#voucherAmountNote');
  // A voucher is a whole number of dollars. "75.50" is 75, and says so. Anything that is not
  // plainly an amount ("-20", "abc") is no amount at all, so the button and the message hold
  // none. (Until 2026-12-29 every non-digit was simply dropped, which made 75.50 into 7,550.)
  function customAmount() {
    const typed = customInput.value.trim();
    const m = typed.replace(/^\$\s*/, '').replace(/,(?=\d{3}(\D|$))/g, '').match(/^(\d+)(\.\d*)?$/);
    const n = m ? Number(m[1]) : 0;
    if (note) note.hidden = !typed || (n > 0 && !/\.\d/.test(typed));
    return n > 0 ? n : null;
  }
  function update() {
    const o = chosen();
    $$('.bk-session', wrap).forEach(l => l.classList.toggle('is-selected', !!l.querySelector('input:checked')));
    customField.hidden = !o.isCustom;
    applyOps(voucherView(content, o, {
      amount: o.isCustom ? customAmount() : o.amount,
      to: forInput.value.trim(),
      from: fromInput.value.trim()
    }));
  }

  wrap.addEventListener('change', update);
  [customInput, forInput, fromInput].forEach(el => el.addEventListener('input', update));
  // A reload can hand back what was typed before. By `pageshow` it has.
  window.addEventListener('pageshow', update);
}
