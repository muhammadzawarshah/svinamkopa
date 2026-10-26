import { CustomerDashboardApp } from '@/components/platform/CustomerDashboardApp';

export const metadata = { title: 'Wedding dashboard | Wedding Studio' };

export default function Page() {
  return <CustomerDashboardApp view="overview" />;
}
