import { AuthShell } from '@/components/auth/AuthShell';
import { authPhoto } from '@/components/auth/useAuthPhoto';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';

export const metadata = { title: 'Reset your password · Wedding Studio' };

export default async function ForgotPasswordPage() {
  return (
    <AuthShell
      photo={await authPhoto()}
      line="It happens. One email and you are back in."
      label="Password reset"
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
