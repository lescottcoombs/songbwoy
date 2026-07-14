import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useCrawlMerchantMenu } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Download, Link2, AlertTriangle, Loader2, Database, Image as ImageIcon, Info, ArrowRight, ScanLine } from 'lucide-react';

const formSchema = z.object({
  url: z.string().url({ message: "Please enter a valid URL." }),
  category: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export default function CrawlerPage() {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      url: "",
      category: "",
    },
  });

  const crawlMutation = useCrawlMerchantMenu();

  const onSubmit = (data: FormValues) => {
    crawlMutation.mutate({
      data: {
        url: data.url,
        category: data.category || null,
      }
    });
  };

  const handleDownload = () => {
    if (!crawlMutation.data?.csv) return;
    const blob = new Blob([crawlMutation.data.csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'menu_crawl_results.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isSuccess = crawlMutation.isSuccess && crawlMutation.data;
  const isError = crawlMutation.isError;
  const isPending = crawlMutation.isPending;

  return (
    <div className="min-h-[100dvh] flex bg-muted/30">
      {/* Sidebar / Form Area */}
      <aside className="w-[400px] flex flex-col bg-card border-r shadow-sm shrink-0 relative z-10">
        <div className="p-6 border-b bg-primary text-primary-foreground">
          <div className="flex items-center gap-2 mb-2">
            <ScanLine className="w-6 h-6 text-accent" />
            <h1 className="text-xl font-bold tracking-tight">Menu Crawler</h1>
          </div>
          <p className="text-primary-foreground/80 text-sm leading-relaxed">
            Extract products, prices, and images from public merchant pages into a ready-to-use CSV.
          </p>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-6 space-y-6">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                <div className="space-y-4">
                  <FormField
                    control={form.control}
                    name="url"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Target URL</FormLabel>
                        <FormControl>
                          <div className="relative">
                            <Link2 className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="https://merchant.com/menu" className="pl-9 bg-muted/50 border-muted-foreground/20 focus-visible:bg-background transition-colors" {...field} />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="category"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Category Override (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Beverages" className="bg-muted/50 border-muted-foreground/20 focus-visible:bg-background transition-colors" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <Button 
                  type="submit" 
                  disabled={isPending} 
                  className="w-full h-11 text-base font-semibold shadow-md transition-all active:scale-[0.98]"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Crawling...
                    </>
                  ) : (
                    <>
                      Start Crawl <ArrowRight className="ml-2 h-5 w-5" />
                    </>
                  )}
                </Button>
              </form>
            </Form>

            {isError && (
              <Alert variant="destructive" className="border-destructive/50 bg-destructive/10 animate-in fade-in slide-in-from-bottom-2">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Crawl Failed</AlertTitle>
                <AlertDescription className="text-sm opacity-90 mt-1">
                  {crawlMutation.error?.data?.error || "Could not fetch or parse the provided URL. Please check the link and try again."}
                </AlertDescription>
              </Alert>
            )}

            {isSuccess && (
              <div className="pt-4 border-t space-y-4 animate-in fade-in slide-in-from-bottom-4">
                <Card className="border-primary/20 shadow-sm bg-primary/5">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <Database className="w-4 h-4 text-primary" />
                      Crawl Complete
                    </CardTitle>
                    <CardDescription>
                      Found {crawlMutation.data.itemCount} items matching the extraction rules
                      {crawlMutation.data.pagesCrawled > 1 && (
                        <> across {crawlMutation.data.pagesCrawled} pages</>
                      )}
                      .
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button 
                      onClick={handleDownload} 
                      className="w-full bg-accent hover:bg-accent/90 text-accent-foreground shadow-lg hover:shadow-xl transition-all"
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Download CSV
                    </Button>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </ScrollArea>
      </aside>

      {/* Main Content / Preview Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-background/50 overflow-hidden relative">
        {isPending && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm z-20 animate-in fade-in duration-300">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-6 shadow-inner">
              <Loader2 className="h-8 w-8 text-primary animate-spin" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">Analyzing Page</h3>
            <p className="text-muted-foreground text-sm mt-2 max-w-sm text-center">
              Fetching content, parsing lists, and extracting structure...
            </p>
          </div>
        )}

        {!isSuccess && !isPending && !isError && (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground p-8">
            <div className="w-24 h-24 rounded-full bg-muted/50 flex items-center justify-center mb-6">
              <Database className="h-10 w-10 text-muted-foreground/50" />
            </div>
            <h2 className="text-xl font-semibold text-foreground">Awaiting Input</h2>
            <p className="mt-2 text-center max-w-md">
              Paste a link in the sidebar to extract menus, groceries, or product lists into a structured format.
            </p>
          </div>
        )}

        {isSuccess && (
          <div className="flex-1 flex flex-col overflow-hidden animate-in fade-in duration-500">
            <header className="p-6 border-b bg-card shrink-0 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
                  Preview 
                  <Badge variant="secondary" className="font-mono text-xs px-2">{crawlMutation.data.itemCount} rows</Badge>
                  {crawlMutation.data.pagesCrawled > 1 && (
                    <Badge variant="outline" className="font-mono text-xs px-2">{crawlMutation.data.pagesCrawled} pages</Badge>
                  )}
                </h2>
                <div className="text-sm text-muted-foreground mt-1 flex items-center gap-2">
                  <span className="font-medium text-foreground">Category:</span> {crawlMutation.data.category}
                  <span className="mx-2 opacity-50">&bull;</span>
                  <span className="font-medium text-foreground">Source:</span> 
                  <a href={crawlMutation.data.sourceUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline truncate max-w-xs inline-block align-bottom">
                    {crawlMutation.data.sourceUrl}
                  </a>
                </div>
              </div>
            </header>
            
            <div className="flex-1 overflow-auto p-6 space-y-6">
              {crawlMutation.data.warnings && crawlMutation.data.warnings.length > 0 && (
                <Alert className="bg-warning/10 text-warning-foreground border-warning/20">
                  <Info className="h-4 w-4 text-warning" />
                  <AlertTitle>Extraction Notes</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc pl-5 mt-2 space-y-1 opacity-90 text-sm">
                      {crawlMutation.data.warnings.map((warning, i) => (
                        <li key={i}>{warning}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}

              <div className="border rounded-lg shadow-sm bg-card overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="w-[60px]"></TableHead>
                      <TableHead className="w-[300px]">Title</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead className="text-right">Source Link</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {crawlMutation.data.items.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                          No items found matching the pattern.
                        </TableCell>
                      </TableRow>
                    ) : (
                      crawlMutation.data.items.map((item, idx) => (
                        <TableRow key={idx} className="group hover:bg-muted/30 transition-colors">
                          <TableCell>
                            {item.imageUrl ? (
                              <div className="w-10 h-10 rounded-md overflow-hidden border bg-muted shrink-0 flex items-center justify-center">
                                <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" loading="lazy" />
                              </div>
                            ) : (
                              <div className="w-10 h-10 rounded-md border border-dashed border-muted-foreground/30 bg-muted/30 flex items-center justify-center text-muted-foreground/50 shrink-0">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="font-medium">
                            <span className="line-clamp-2" title={item.title}>{item.title}</span>
                          </TableCell>
                          <TableCell>
                            {item.price !== null ? (
                              <Badge variant="outline" className="font-mono bg-background">
                                ${item.price.toFixed(2)}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground text-sm italic">N/A</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {item.sku ? (
                              <code className="text-xs bg-muted px-1.5 py-0.5 rounded text-muted-foreground">{item.sku}</code>
                            ) : (
                              <span className="text-muted-foreground text-sm italic">N/A</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {item.sourceUrl ? (
                              <Button variant="ghost" size="icon" asChild className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity">
                                <a href={item.sourceUrl} target="_blank" rel="noreferrer" title="Open Source Link">
                                  <Link2 className="w-4 h-4" />
                                </a>
                              </Button>
                            ) : (
                              <span className="text-muted-foreground text-sm italic pr-3">N/A</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
