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
  // Digits only — a voucher amount is a whole number of dollars.
  function customAmount() {
    const n = parseInt(String(customInput.value).replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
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
