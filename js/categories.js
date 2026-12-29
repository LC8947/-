// 六個初始項目。id 固定不變，名稱之後可以改。

/** 「訂閱費」項目的 id。記在這個項目的帳會連到訂閱費清單 */
export const SUBSCRIPTION_ID = 'subscription';

/** 收入不在項目清單裡，固定用這一個。收入存在獨立的資料表，不會被當成支出 */
export const INCOME = { id: 'income', name: '收入', icon: 'income', color: 'green' };

export const DEFAULT_CATEGORIES = [
  { id: 'food', name: '飲食', icon: 'food', color: 'amber', isMeal: true },
  { id: 'drink', name: '手搖', icon: 'drink', color: 'teal', isMeal: true },
  { id: 'social', name: '社交', icon: 'social', color: 'blue', isMeal: false },
  { id: 'date', name: '約會', icon: 'heart', color: 'pink', isMeal: false },
  { id: SUBSCRIPTION_ID, name: '訂閱費', icon: 'subscription', color: 'violet', isMeal: false },
  { id: 'other', name: '其他', icon: 'other', color: 'gray', isMeal: false },
].map((c, order) => ({ ...c, order, hidden: false }));
