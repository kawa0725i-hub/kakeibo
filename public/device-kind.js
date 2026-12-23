// 使っているスマホの種類

export const isAndroid = /Android/.test(navigator.userAgent);

// iPad は、Mac と名乗る
export const isIphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** ホーム画面のアイコンから開いているか。 */
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
