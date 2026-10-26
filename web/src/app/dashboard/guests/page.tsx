import { CustomerDashboardApp } from '@/components/platform/CustomerDashboardApp';

export const metadata = { title: 'Guest access | Wedding Studio' };

export default function Page() {
  return <CustomerDashboardApp view="guests" />;
}
