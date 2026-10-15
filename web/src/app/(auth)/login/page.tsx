import { AuthShell } from '@/components/auth/AuthShell';
import { authPhoto } from '@/components/auth/useAuthPhoto';
import { SignInForm } from '@/components/auth/SignInForm';

export const metadata = { title: 'Sign in · Wedding Studio' };

export default async function LoginPage() {
  return (
    <AuthShell
      photo={await authPhoto()}
      line="The day goes by. The memories stay."
      label="Welcome back"
    >
      <SignInForm />
    </AuthShell>
  );
}
