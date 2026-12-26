import { BrandMark } from "@/components/nucleo/icons";
import ParticleScene from "@/components/nucleo/particle-scene";
import type { ReactNode } from "react";

/**
 * Sign-in screens: the particle scene on one side and the form on the other.
 * On a phone the scene sits above the form, small enough for the button to stay
 * on the first screen with the keyboard closed.
 */
export default function AuthShell({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="relative min-h-[calc(100dvh-4.5rem)] overflow-hidden px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] lg:px-6">
      <ParticleScene
        shapes={["ring", "bubble"]}
        fit={0.84}
        columns={[0, 520]}
        delay={4.4}
        className="absolute inset-x-0 top-0 h-[290px] [mask-image:linear-gradient(transparent,#000_8%,#000_78%,transparent)] lg:inset-y-0 lg:h-auto lg:[mask-image:linear-gradient(transparent,#000_8%)]"
      />
      <div className="relative flex flex-col lg:min-h-[calc(100dvh-6.5rem)] pt-[290px] lg:ml-auto lg:w-[440px] lg:justify-center lg:pr-6 lg:pt-0">
        <p className="mb-6 flex items-center gap-3 text-lg font-medium uppercase text-white">
          <BrandMark size={38} /> TakeChat
        </p>
        <h1 className="page-title">{title}</h1>
        {description && <p className="mt-3 text-muted">{description}</p>}
        <div className="mt-7">{children}</div>
      </div>
    </main>
  );
}
