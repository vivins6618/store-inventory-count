export const STORAGE_KEY = 'store-inventory-records';

export const DEFAULT_STORE = '北辰店';
export const STORES = [DEFAULT_STORE];
export const LOGO_PATH = '/vivins-logo.png';

export const AREAS = [
  { key: 'A', label: 'A区' },
  { key: 'B', label: 'B区' },
  { key: 'C', label: 'C区' },
  { key: 'E', label: 'E区' },
  { key: 'D', label: 'D区' },
  { key: 'shoe', label: '鞋区' },
  { key: 'other', label: '其他区' },
];

export const DESTINATIONS = [
  { value: '已售', label: '已售' },
  { value: '调出', label: '调出' },
  { value: '送洗', label: '送洗' },
  { value: '送修', label: '送修' },
  { value: '拍摄', label: '拍摄' },
  { value: '客户试背', label: '客户试背' },
  { value: '寄存取回', label: '寄存取回' },
  { value: '其他', label: '其他' },
];

export const STATUS_LABELS = {
  draft: '草稿',
  submitted: '已提交，待复核',
  confirmed: '已确认锁定',
};

export const CATEGORIES = ['手袋', '钱包', '鞋履', '配饰', '服装', '其他'];

export const SHIFTS = ['早班', '晚班', '全天'];
