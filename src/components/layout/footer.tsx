import Image from 'next/image';

export function Footer() {
  return (
    <footer className="mt-auto flex justify-center py-8 pb-24 md:pb-8">
      <Image
        src="https://placehold.co/600x100.png"
        alt="Contact Information"
        width={600}
        height={100}
        data-ai-hint="contact details banner"
        className="rounded-lg object-cover"
      />
    </footer>
  );
}
