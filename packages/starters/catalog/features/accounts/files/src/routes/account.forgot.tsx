import { createFileRoute } from '@tanstack/react-router';
import { ForgotForm } from '@/features/accounts/AccountForms.tsx';

export const Route = createFileRoute('/account/forgot')({ component: ForgotForm });
