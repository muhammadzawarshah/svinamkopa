import { AuthShell } from '@/components/auth/AuthShell';
import { authPhoto } from '@/components/auth/useAuthPhoto';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';

export const metadata = { title: 'Choose a new password · Wedding Studio' };

export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <AuthShell
      photo={await authPhoto()}
      line="Choose something you will remember this time."
      label="New password"
    >
      <ResetPasswordForm token={token} />
    </AuthShell>
  );
}
