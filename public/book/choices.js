// カテゴリと支払い方法。選ぶものとして、同じ決まりで足す、直す、消す。並びは、そのまま画面の順番
import { invalid, notFound, unreadable } from './errors.js';
import { oneOf, text, validate } from './validate.js';

const name = text(20, { required: '名前を入れてください' });

export const categoryRules = {
  type: oneOf(['INCOME', 'EXPENSE'], '収入か支出かを選んでください'),
  name,
  icon: (value) => {
    if (!/^[a-z]{1,20}$/.test(value ?? '')) throw invalid({ '': '絵を選んでください' });
    return value;
  },
};

export const paymentRules = { kind: oneOf(['CASH', 'CARD', 'E_MONEY'], '種類を選んでください'), name };

/** of は settings の中の名前。group は、その中では同じ名前を使えない区切り。 */
function choices({ of, label, usedAs, group, rules }) {
  const inSameGroup = (a, b) => !group || a[group] === b[group];

  /** 使わなくなって隠したものも含む。 */
  const list = ({ settings }) => settings[of];

  /** 前に隠した同じ名前のものがあれば、それを元に戻す。 */
  function add(book, value) {
    const input = validate(rules, value);
    const same = findSameName(list(book), input);
    if (same && !same.hidden) throw sameName();
    if (same) return Object.assign(same, input, { hidden: false });
    const added = { id: crypto.randomUUID(), ...input, hidden: false };
    list(book).push(added);
    return added;
  }

  function update(book, { id, input: value }) {
    const input = validate(rules, value);
    const current = find(list(book), id);
    if (!inSameGroup(current, input)) throw invalid({ type: '収入と支出は入れ替えられません' });
    if (findSameName(list(book).filter((x) => x !== current), input)) throw sameName();
    return Object.assign(current, input);
  }

  /** 使ったことがあるものは、過去の明細に名前を出すため、消さずに隠す。 */
  function remove(book, id) {
    const all = list(book);
    const current = find(all, id);
    if (group && !all.some((x) => x !== current && !x.hidden && inSameGroup(x, current))) {
      throw invalid({ name: '最後の1つは消せません。先に別のカテゴリを足してください' });
    }
    if (isUsed(book, id)) current.hidden = true;
    else all.splice(all.indexOf(current), 1);
  }

  /** ids の順番に並べる。ids にないものの場所は変えない。 */
  function reorder(book, ids) {
    if (!Array.isArray(ids)) throw unreadable();
    const all = list(book);
    const moved = ids.map((id) => all.find((x) => x.id === id)).filter(Boolean);
    const places = moved.map((x) => all.indexOf(x)).sort((a, b) => a - b);
    places.forEach((place, i) => (all[place] = moved[i]));
  }

  function isUsed({ settings, months, month }, id) {
    const uses = (x) => x?.[usedAs] === id;
    return uses(settings.commute) || settings.fixedCosts.some(uses) || settings.subscriptions.some(uses)
      || months().some((m) => month(m).some(uses));
  }

  const findSameName = (all, input) => all.find((x) => x.name === input.name && inSameGroup(x, input));

  function find(all, id) {
    const found = all.find((x) => x.id === id);
    if (!found) throw notFound(`この${label}は見つかりません。削除されたかもしれません`);
    return found;
  }

  const sameName = () => invalid({ name: `同じ名前の${label}があります` });

  return { list, add, update, remove, reorder };
}

export const categories = choices({
  of: 'categories', label: 'カテゴリ', usedAs: 'categoryId', rules: categoryRules,
  group: 'type', // 収入と支出では、同じ名前があってもよい
});

export const payments = choices({ of: 'payments', label: '支払い方法', usedAs: 'paymentMethodId', rules: paymentRules });
