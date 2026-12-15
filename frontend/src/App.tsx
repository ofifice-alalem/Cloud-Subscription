import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/toaster';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ComponentsShowcase } from '@/pages/ComponentsShowcase';

export function App() {
  const isComponentsRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/components');

  return (
    <TooltipProvider delayDuration={200}>
      {isComponentsRoute ? (
        <ComponentsShowcase />
      ) : (
        <main className="flex min-h-screen items-center justify-center bg-background p-6">
          <Card className="w-full max-w-lg">
            <CardHeader>
              <CardTitle className="text-2xl">نظام إدارة الاشتراكات السحابية</CardTitle>
              <CardDescription>
                تم تجهيز نظام التصميم الموحد للواجهة الأمامية مع دعم اللغة العربية وRTL وخط Tajawal.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Button asChild>
                <a href="/components">استعراض مكتبة المكونات (/components)</a>
              </Button>
            </CardContent>
          </Card>
        </main>
      )}
      <Toaster />
    </TooltipProvider>
  );
}

export default App;
