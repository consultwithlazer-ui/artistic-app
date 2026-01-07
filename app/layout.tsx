import "./globals.css";
import Image from "next/image";
import Link from "next/link";
import IdleLogout from "./_components/IdleLogout";

export const metadata = {
  title: "Artistic App",
  description: "Daily Site Reports",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900">
        {/* Global idle logout after 60 seconds of inactivity */}
        <IdleLogout idleMs={60_000} />

        {/* Global header */}
        <header className="border-b border-gray-300 bg-white print:hidden">
          <div className="mx-auto max-w-6xl px-4 py-6">
            <div className="flex flex-col items-center justify-center gap-4 text-center">
              {/* Centered brand */}
              <Link href="/portal" className="flex flex-col items-center gap-3">
                <div className="relative h-[72px] w-[72px] rounded-xl border-2 border-gray-900 bg-white shadow-sm">
                  <Image
                    src="/logo.png"
                    alt="Company Logo"
                    fill
                    sizes="72px"
                    className="object-contain p-1"
                    priority
                  />
                </div>

                <div>
                  <div className="text-4xl font-extrabold tracking-wider">
                    ARTISTIC
                  </div>
                  <div className="mt-1 text-lg font-semibold text-gray-700">
                    Daily Site Reports
                  </div>
                </div>
              </Link>

              {/* Navigation + Logout */}
              <nav className="mt-2 flex flex-wrap items-center justify-center gap-4 text-sm font-semibold">
                <Link
                  href="/sm"
                  className="rounded-md border border-gray-400 bg-white px-6 py-2.5 hover:bg-gray-100"
                >
                  SM PORTAL
                </Link>

                <Link
                  href="/gm"
                  className="rounded-md border border-gray-400 bg-white px-6 py-2.5 hover:bg-gray-100"
                >
                  GM PORTAL
                </Link>

                {/* Logout: form POST so the server clears httpOnly cookie */}
                <form action="/api/auth/logout" method="POST">
                  <button
                    type="submit"
                    className="rounded-md border border-red-500 bg-white px-6 py-2.5 text-red-700 hover:bg-red-50"
                    title="Log out"
                  >
                    LOG OUT
                  </button>
                </form>
              </nav>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main>{children}</main>
      </body>
    </html>
  );
}
