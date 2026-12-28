import { Laptop, BookOpen, Building2, Clock } from 'lucide-react'

// Labels/copy live in messages (home.programs.<mkey>.*); icons/hrefs stay here.
// Shared by the homepage tiles and the /programs/<slug> details pages.
export const programs = [
  {
    icon: Laptop,
    mkey: 'online',
    slug: 'online',
    mode: 'ONLINE',
    accent: 'text-violet-600',
    ring: 'from-violet-500 to-fuchsia-500',
    links: [
      { key: 'ug', href: '/courses?mode=ONLINE&level=UG' },
      { key: 'pg', href: '/courses?mode=ONLINE&level=PG' },
      { key: 'diploma', href: '/courses?mode=ONLINE&level=DIPLOMA' },
      { key: 'certificate', href: '/courses?mode=ONLINE&level=CERTIFICATE' },
    ],
    ctaHref: '/courses?mode=ONLINE',
  },
  {
    icon: BookOpen,
    mkey: 'distance',
    slug: 'distance',
    mode: 'DISTANCE',
    accent: 'text-orange-600',
    ring: 'from-orange-500 to-amber-500',
    links: [
      { key: 'ug', href: '/courses?mode=DISTANCE&level=UG' },
      { key: 'pg', href: '/courses?mode=DISTANCE&level=PG' },
      { key: 'diploma', href: '/courses?mode=DISTANCE&level=DIPLOMA' },
      { key: 'certificate', href: '/courses?mode=DISTANCE&level=CERTIFICATE' },
    ],
    ctaHref: '/courses?mode=DISTANCE',
  },
  {
    icon: Building2,
    mkey: 'regular',
    slug: 'regular',
    mode: 'REGULAR',
    accent: 'text-emerald-600',
    ring: 'from-emerald-500 to-teal-500',
    links: [
      { key: 'engineering', href: '/courses?mode=REGULAR&stream=ENGINEERING' },
      { key: 'medical', href: '/courses?mode=REGULAR&stream=MEDICAL' },
      { key: 'law', href: '/courses?mode=REGULAR&stream=LAW' },
      { key: 'management', href: '/courses?mode=REGULAR&stream=MANAGEMENT' },
    ],
    ctaHref: '/courses?mode=REGULAR',
  },
  {
    icon: Clock,
    mkey: 'partTime',
    slug: 'part-time',
    mode: 'PART_TIME',
    accent: 'text-pink-600',
    ring: 'from-pink-500 to-rose-500',
    links: [
      { key: 'weekend', href: '/courses?mode=PART_TIME' },
      { key: 'evening', href: '/courses?mode=PART_TIME&level=CERTIFICATE' },
      { key: 'hybrid', href: '/courses?mode=HYBRID' },
      { key: 'shortTerm', href: '/courses?level=CERTIFICATE' },
    ],
    ctaHref: '/courses?mode=PART_TIME',
  },
] as const
