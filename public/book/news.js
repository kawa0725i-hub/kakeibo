// アプリの新しくなったところ。本番に送るときに、使う人に関係のある変更なら、一番上に足す
/** 新しい順。id は日付で、同じ日に2回足すときは 2027-01-10b のようにする。screen は、押したときに開く画面。 */
export const NEWS = [
  { id: '2026-12-23', items: [
    { pic: 'news', tone: 4, title: 'ニュース', text: '新しくなったら、開いたときに1回だけお知らせします。前の分も、設定の「ニュース」で読めます' },
    { pic: 'coin', tone: 4, title: '月ごとの予算', text: '旅行の月だけ増やすなど、先の月の予算も決められます', screen: 'budget' },
    { pic: 'phone', tone: 5, title: 'PayPayのスクショ', text: '取引履歴のスクショから、まとめて入れられます', screen: 'paypay' },
    { pic: 'message-box', tone: 4, title: '目安箱', text: 'ほしいものや困ったことを、匿名で書けます', screen: 'suggestions' },
    { pic: 'star', tone: 4, title: 'はじめての説明', text: '使い方を、晃が1つずつ教えます', screen: 'guide' },
    { pic: 'file', tone: 6, title: 'PDFの領収書', text: 'ネットの店の領収書を、PDFのまま読み取れます' },
    { pic: 'picture', tone: 3, title: 'レシートの拡大', text: '読み取ったレシートを、2本の指で大きくできます' },
  ] },
];

/** 最後に読んだニュースの id。始めたばかりの人には、それより前のニュースを知らせない。 */
export const latestNews = () => NEWS[0].id;

/** まだ読んでいないニュースの id。前から使っている人の設定には newsRead がないので、全部になる。 */
export const unreadNews = ({ settings }) => NEWS.map((x) => x.id).filter((id) => id > (settings.newsRead ?? ''));

/** 全部読んだことにする。 */
export function readNews({ settings }) {
  settings.newsRead = latestNews();
}
