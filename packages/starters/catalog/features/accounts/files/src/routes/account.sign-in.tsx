import { createFileRoute } from '@tanstack/react-router';
import { SignInForm } from '@/features/accounts/AccountForms.tsx';

export const Route = createFileRoute('/account/sign-in')({ component: SignInForm });
