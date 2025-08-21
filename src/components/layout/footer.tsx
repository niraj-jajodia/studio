
import Image from 'next/image';

export function Footer() {
  return (
    <footer className="mt-auto flex justify-center py-8 pb-24 md:pb-8">
      <Image
        src="https://firebasestorage.googleapis.com/v0/b/juordermanagement.firebasestorage.app/o/resources%2FFooter.png?alt=media"
        alt="Contact Information"
        width={400}
        height={67}
        data-ai-hint="contact details banner"
        className="rounded-lg object-cover dark:brightness-0 dark:invert"
      />
    </footer>
  );
}
