import { CustomerDashboardApp } from '@/components/platform/CustomerDashboardApp';

export const metadata = { title: 'Payment history | Svinamkopa' };

export default function Page() {
  return <CustomerDashboardApp view="payments" />;
}
