import { AuthShell } from '@/components/auth/AuthShell';
import { authPhoto } from '@/components/auth/useAuthPhoto';
import { SignUpForm } from '@/components/auth/SignUpForm';

export const metadata = { title: 'Create your account · Wedding Studio' };

export default async function SignupPage() {
  return (
    <AuthShell
      photo={await authPhoto()}
      line="One private space for the day, and for everything your guests bring to it."
      label="Free for 14 days"
    >
      <SignUpForm />
    </AuthShell>
  );
}
