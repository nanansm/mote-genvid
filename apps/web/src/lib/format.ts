import { formatInTimeZone } from 'date-fns-tz';

const WIB_TZ = 'Asia/Jakarta';

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateWIB(date: Date | string | number, pattern = 'd MMM yyyy, HH:mm'): string {
  return formatInTimeZone(date, WIB_TZ, pattern) + ' WIB';
}

export function formatDateShort(date: Date | string | number): string {
  return formatInTimeZone(date, WIB_TZ, 'd MMM yyyy');
}
