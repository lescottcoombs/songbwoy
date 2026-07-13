import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Navbar } from "@/components/shared/navbar";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useListRiderOrgs, useSubmitPartnerApplication } from "@workspace/api-client-react";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";

const applySchema = z.object({
  orgId: z.coerce.number().min(1, "Please select an organization region"),
  companyName: z.string().min(2, "Company name is required"),
  contactName: z.string().min(2, "Contact name is required"),
  contactEmail: z.string().email("Valid email is required"),
  contactPhone: z.string().optional(),
  categoriesInterested: z.string().min(2, "Please specify which vehicle categories you have"),
  message: z.string().optional(),
});

type ApplyFormValues = z.infer<typeof applySchema>;

export default function ApplyPage() {
  const [submitted, setSubmitted] = useState(false);
  const { data: orgs, isLoading: isLoadingOrgs } = useListRiderOrgs();
  const submitApp = useSubmitPartnerApplication();

  const form = useForm<ApplyFormValues>({
    resolver: zodResolver(applySchema),
    defaultValues: {
      companyName: "",
      contactName: "",
      contactEmail: "",
      contactPhone: "",
      categoriesInterested: "",
      message: "",
    },
  });

  const onSubmit = (values: ApplyFormValues) => {
    submitApp.mutate(
      { data: values },
      {
        onSuccess: () => {
          setSubmitted(true);
        },
      }
    );
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex flex-col bg-muted/30">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-4">
          <Card className="max-w-md w-full text-center py-8">
            <CardHeader>
              <div className="mx-auto w-16 h-16 bg-success/20 text-success rounded-full flex items-center justify-center mb-4">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <CardTitle className="text-3xl">Application Received</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-8 text-lg">
                Thank you for your interest in the VONZUU Partner Program. Our team will review your application and be in touch via email soon.
              </p>
              <Button asChild className="w-full">
                <a href="/">Return Home</a>
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-muted/30">
      <Navbar />
      
      <main className="flex-1 max-w-3xl w-full mx-auto p-4 py-12">
        <div className="mb-10 text-center">
          <h1 className="text-4xl font-display font-bold mb-4">Become a Fleet Partner</h1>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Fill out the form below to register your interest in supplying vehicles to the VONZUU platform.
          </p>
        </div>

        <Card className="shadow-lg border-primary/10">
          <CardContent className="p-8">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                
                <FormField
                  control={form.control}
                  name="orgId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Region / Organization</FormLabel>
                      <Select 
                        disabled={isLoadingOrgs} 
                        onValueChange={field.onChange} 
                        defaultValue={field.value?.toString()}
                      >
                        <FormControl>
                          <SelectTrigger className="h-12">
                            <SelectValue placeholder="Select the region you operate in" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {orgs?.map((org) => (
                            <SelectItem key={org.id} value={org.id.toString()}>
                              {org.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="companyName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Company Name</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Acme Logistics" className="h-12" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contactName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Your Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Jane Doe" className="h-12" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contactEmail"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email Address</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="jane@example.com" className="h-12" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contactPhone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone Number (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="+1 (555) 000-0000" className="h-12" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="categoriesInterested"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fleet Categories</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Cars, Box Trucks, Equipment" className="h-12" {...field} />
                      </FormControl>
                      <FormDescription>What kinds of vehicles are you looking to list?</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="message"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Additional Details (Optional)</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Tell us about your fleet size, current operations, etc." 
                          className="resize-none h-32"
                          {...field}
                          value={field.value || ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button type="submit" size="lg" className="w-full h-14 text-lg mt-8" disabled={submitApp.isPending}>
                  {submitApp.isPending ? "Submitting..." : "Submit Application"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
