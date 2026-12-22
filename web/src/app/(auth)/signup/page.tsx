import { publicPageMetadata } from '@/lib/seo';
import { AuthShell } from '@/components/auth/AuthShell';
import { authPhoto } from '@/components/auth/useAuthPhoto';
import { SignUpForm } from '@/components/auth/SignUpForm';

export function generateMetadata() {
  return publicPageMetadata('signup');
}

export default async function SignupPage() {
  return (
    <AuthShell
      photo={await authPhoto()}
      line="Your next chapter starts with a little space."
      label="Free for 2 days"
    >
      <SignUpForm />
    </AuthShell>
  );
}
