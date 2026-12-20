import { createFileRoute } from '@tanstack/react-router';
import { ContactForm } from '@/features/contact/ContactForm.tsx';

export const Route = createFileRoute('/contact')({ component: ContactForm });
