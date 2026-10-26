import { CustomerDashboardApp } from '@/components/platform/CustomerDashboardApp';

export const metadata = { title: 'Account settings | Wedding Studio' };

export default function Page() {
  return <CustomerDashboardApp view="account" />;
}
