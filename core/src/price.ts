/* price.ts — السعر: نفس الحساب اللي كان في scripts/report.mjs (سطر ٤٢–٤٤)، منقول هنا
   عشان السعر يبقى في النواة زي باقي الأرقام، مش في مولّد التقرير.
   سعر الساعة ٤٠٠ جنيه × ١٫٥ ساعة مدرب للجلسة = ٦٠٠
   + ٢٠٪ احتمالية إعادة الجلسة = ١٢٠
   + ٢٥٪ هامش = ١٨٠
   = ٩٠٠ جنيه للجلسة. */

export const PRICE_DEFAULTS = {
  hourly: 400,          // سعر ساعة المدرب — بيغيّره هو في الإعدادات
  retake: 0.2,          // احتمالية إعادة الجلسة (حكم مكتوب، مش رقم من الهوا)
  margin: 0.25,         // الهامش
  hoursPerSession: 1.5, // ساعة جلسة + نص ساعة تحضير ومتابعة
};

/* سعر الجلسة الواحدة. من غير سعر ساعة (hourly) مفيش سعر خالص — null، مش صفر. */
export function sessionPrice({ hourly = null, retake = PRICE_DEFAULTS.retake, margin = PRICE_DEFAULTS.margin, hoursPerSession = PRICE_DEFAULTS.hoursPerSession } = {}) {
  if (typeof hourly !== 'number' || !isFinite(hourly) || hourly <= 0) return null;
  if (typeof retake !== 'number' || !isFinite(retake) || retake < 0) return null;
  if (typeof margin !== 'number' || !isFinite(margin) || margin < 0) return null;
  if (typeof hoursPerSession !== 'number' || !isFinite(hoursPerSession) || hoursPerSession <= 0) return null;
  return Math.round(hourly * hoursPerSession * (1 + retake) * (1 + margin));
}

/* سعر الخطة: عدد الجلسات × سعر الجلسة. عدد الجلسات جاي من computePlan، مش من هنا. */
export function planPrice({ sessions = null, ...price } = {}) {
  const unit = sessionPrice(price);
  if (unit === null) return null;
  if (sessions === null || sessions === undefined || !isFinite(sessions)) return null;
  return { unit, sessions, total: sessions * unit };
}
