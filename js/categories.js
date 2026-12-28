// 六個初始項目。id 固定不變，名稱之後可以改。

export const DEFAULT_CATEGORIES = [
  { id: 'food', name: '飲食', icon: 'food', color: 'amber', isMeal: true },
  { id: 'drink', name: '手搖', icon: 'drink', color: 'teal', isMeal: true },
  { id: 'social', name: '社交', icon: 'social', color: 'blue', isMeal: false },
  { id: 'date', name: '約會', icon: 'heart', color: 'pink', isMeal: false },
  { id: 'subscription', name: '訂閱費', icon: 'subscription', color: 'violet', isMeal: false },
  { id: 'other', name: '其他', icon: 'other', color: 'gray', isMeal: false },
].map((c, order) => ({ ...c, order, hidden: false }));
