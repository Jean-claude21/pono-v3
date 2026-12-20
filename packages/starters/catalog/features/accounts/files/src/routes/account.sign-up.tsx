import { createFileRoute } from '@tanstack/react-router';
import { SignUpForm } from '@/features/accounts/AccountForms.tsx';

export const Route = createFileRoute('/account/sign-up')({ component: SignUpForm });
