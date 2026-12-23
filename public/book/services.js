// サブスクを追加するときに選ぶ、サービスとプランの一覧。登録ずみのサブスクには影響しない
import { invalid, notFound } from './errors.js';
import { list, money, oneOf, text, validate } from './validate.js';

export const serviceRules = {
  name: text(50, { required: 'サービスの名前を入れてください' }),
  plans: list({
    name: text(50, { required: 'プランの名前を入れてください' }),
    price: money('料金'),
    cycle: oneOf(['MONTHLY', 'YEARLY'], '払い方を選んでください'),
  }, { required: 'プランを1つ以上入れてください', max: 20, tooMany: 'プランは20個までです' }),
};

function find(all, id) {
  const found = all.find((s) => s.id === id);
  if (!found) throw notFound('このサービスは見つかりません。削除されたかもしれません');
  return found;
}

function checkName(all, name, id) {
  if (all.some((s) => s.name === name && s.id !== id)) throw invalid({ name: '同じ名前のサービスがあります' });
}

export const services = {
  list: ({ settings }) => settings.services,

  add({ settings }, value) {
    const input = validate(serviceRules, value);
    checkName(settings.services, input.name);
    settings.services.push({ id: crypto.randomUUID(), ...input });
  },

  update({ settings }, { id, input: value }) {
    const input = validate(serviceRules, value);
    checkName(settings.services, input.name, id);
    Object.assign(find(settings.services, id), input);
  },

  remove({ settings }, id) {
    settings.services.splice(settings.services.indexOf(find(settings.services, id)), 1);
  },
};
