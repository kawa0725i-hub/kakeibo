import { api } from '../api.js';
import { useForm } from '../composables.js';
import { saveAndOpen } from '../passwords.js';
import { go, store } from '../store.js';

/**
 * 招待コードを使う画面。初めての人はIDとパスワードを決め、忘れた人はパスワードを決め直す。
 * 送られてきたリンク（#invite?code=…）から開くと、コードは入った状態になる。
 */
export const Join = {
  setup: () => ({ go, form: useForm() }),
  data: () => ({ code: store.params.code ?? '', invite: null, startOver: false, id: '', password: '', phrase: '' }),
  computed: {
    /** 前の記録があって、合言葉で開けるとき。 */
    recovering() {
      return Boolean(this.invite?.account) && !this.startOver;
    },
  },
  created() {
    if (this.code) this.check();
  },
  methods: {
    check() {
      return this.form.run(async () => {
        this.invite = await api.checkInvite(this.code);
        this.id = this.invite.account?.id ?? this.invite.name;
      });
    },
    save() {
      const { code, startOver, id, password, phrase, recovering } = this;
      return this.form.run(async () => {
        if (recovering) await api.recover({ code, account: { ...this.invite.account }, phrase, password });
        else await api.join({ code, startOver, id, password });
        await saveAndOpen(id, password);
      });
    },
    beginAgain() {
      this.form.reset();
      this.startOver = true;
    },
  },
  template: `
    <main class="gate">
      <template v-if="!invite">
        <h1>招待コード</h1>
        <purse/>
        <form class="form" @submit.prevent="check" novalidate>
          <field label="招待コード" :error="form.errors.code ?? form.message"><input class="code" v-model="code" maxlength="100"
            placeholder="ABCD-EFGH-JKLM" autocomplete="off" autocapitalize="characters" spellcheck="false"></field>
          <button class="primary" :disabled="form.busy">次へ</button>
        </form>
      </template>

      <template v-else>
        <h1>{{ recovering ? 'パスワードを決め直す' : 'ようこそ！' }}</h1>
        <purse/>
        <form class="form" method="post" @submit.prevent="save" novalidate>
          <p v-if="!recovering" class="center">{{ invite.name }}さん、IDとパスワードを決めてください</p>
          <field label="ID" :error="form.errors.id" :note="recovering ? '' : 'このままでも、好きなものに変えてもいいよ'"><input name="username" v-model="id" maxlength="50"
            :readonly="recovering" autocomplete="username" autocapitalize="none" spellcheck="false"></field>
          <field v-if="recovering" label="合言葉" :error="form.errors.phrase" note="最初にメモした、ひらがなの言葉4つ"><input v-model="phrase" maxlength="100"
            placeholder="さくら りんご でんしゃ ねこ" autocomplete="off" spellcheck="false"></field>
          <field :label="recovering ? '新しいパスワード' : 'パスワード'" :error="form.errors.password" note="10文字以上。保存すると、次から入力なしだよ"><password-input v-model="password" is-new/></field>
          <p v-if="form.message && !Object.keys(form.errors).length" class="form-message" role="alert">{{ form.message }}</p>
          <button class="primary" :disabled="form.busy">{{ form.busy ? '準備しています…' : '決める' }}</button>
        </form>
        <confirm-button v-if="recovering" label="合言葉もわからないとき" question="合言葉がないと、前の記録は開けません。全部消して、最初から始めますか？" yes="全部消して始める" @yes="beginAgain"/>
      </template>
      <button class="text-button" @click="go('home')">やめる</button>
    </main>`,
};
