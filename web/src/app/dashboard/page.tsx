import { CustomerDashboardApp } from '@/components/platform/CustomerDashboardApp';

export const metadata = { title: 'Wedding dashboard | Svinamkopa' };

export default function Page() {
  return <CustomerDashboardApp view="overview" />;
}
