import { CustomerDashboardApp } from '@/components/platform/CustomerDashboardApp';

export const metadata = { title: 'Payment history | Wedding Studio' };

export default function Page() {
  return <CustomerDashboardApp view="payments" />;
}
