import React, { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertCircle, CheckCircle2, Upload } from "lucide-react";
import { useBulkCreateVehicles, getListVehiclesQueryKey } from "@/hooks/use-fleet";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LABELS } from "@/lib/constants";
import type { VehicleCategory } from "@workspace/api-client-react";

const CATEGORIES: VehicleCategory[] = ["escooter", "ebike", "car", "truck", "equipment"];
const EXPECTED_COLUMNS = ["code", "category", "licensePlate", "dailyRate", "batteryPercent", "ratePlanId"];

const SAMPLE_CSV = `code,category,licensePlate,dailyRate,batteryPercent,ratePlanId
PTR-CAR-001,car,PJ-8841,55,,
PTR-CAR-002,car,PJ-8842,55,,
PTR-TRK-001,truck,PJ-9012,120,,`;

type ParsedRow = {
  code: string;
  category: VehicleCategory | "";
  licensePlate: string | null;
  dailyRate: number | null;
  batteryPercent: number | null;
  ratePlanId: number | null;
  clientError: string | null;
};

/** Minimal CSV parser: no quoted-field/embedded-comma support, which matches the flat plate/rate exports partners actually send. */
function parseCsv(text: string): { rows: ParsedRow[]; headerError: string | null } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length === 0) return { rows: [], headerError: null };

  const header = lines[0]!.split(",").map((h) => h.trim());
  if (!header.includes("code") || !header.includes("category")) {
    return { rows: [], headerError: `First row must be a header including at least "code" and "category" columns (got: ${header.join(", ")})` };
  }

  const rows: ParsedRow[] = lines.slice(1).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    const get = (name: string) => {
      const idx = header.indexOf(name);
      return idx === -1 ? "" : (cells[idx] ?? "");
    };

    const code = get("code");
    const categoryRaw = get("category");
    const category = CATEGORIES.includes(categoryRaw as VehicleCategory) ? (categoryRaw as VehicleCategory) : "";
    const licensePlate = get("licensePlate") || null;
    const dailyRateRaw = get("dailyRate");
    const batteryRaw = get("batteryPercent");
    const ratePlanRaw = get("ratePlanId");

    let clientError: string | null = null;
    if (!code) clientError = "Missing unit code";
    else if (!category) clientError = `Unknown category "${categoryRaw}" -- must be one of ${CATEGORIES.join(", ")}`;

    return {
      code,
      category,
      licensePlate,
      dailyRate: dailyRateRaw ? Number(dailyRateRaw) : null,
      batteryPercent: batteryRaw ? Number(batteryRaw) : null,
      ratePlanId: ratePlanRaw ? Number(ratePlanRaw) : null,
      clientError,
    };
  });

  return { rows, headerError: null };
}

export function BulkUploadVehiclesDialog({ open, onOpenChange, partners }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partners: { id: number; name: string }[];
}) {
  const [partnerId, setPartnerId] = useState<string>("");
  const [csvText, setCsvText] = useState("");
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [createdCount, setCreatedCount] = useState<number | null>(null);

  const bulkMut = useBulkCreateVehicles();
  const queryClient = useQueryClient();

  const reset = () => {
    setPartnerId("");
    setCsvText("");
    setRows([]);
    setHeaderError(null);
    setRowErrors({});
    setCreatedCount(null);
  };

  const handleParse = () => {
    setCreatedCount(null);
    const { rows: parsed, headerError: err } = parseCsv(csvText);
    setHeaderError(err);
    setRows(parsed);
    setRowErrors({});
  };

  const handleSubmit = () => {
    if (!partnerId) {
      toast.error("Select which partner these vehicles belong to");
      return;
    }
    const validRows = rows.filter((r) => !r.clientError);
    if (validRows.length === 0) {
      toast.error("No valid rows to import -- fix the flagged rows first");
      return;
    }

    bulkMut.mutate(
      {
        data: {
          partnerId: parseInt(partnerId, 10),
          vehicles: validRows.map((r) => ({
            code: r.code,
            category: r.category as VehicleCategory,
            attributes: {
              ...(r.licensePlate != null ? { licensePlate: r.licensePlate } : {}),
              ...(r.dailyRate != null ? { dailyRate: r.dailyRate } : {}),
            },
            batteryPercent: r.batteryPercent,
            ratePlanId: r.ratePlanId,
          })),
        },
      },
      {
        onSuccess: (result) => {
          queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
          setCreatedCount(result.created.length);
          if (result.errors.length === 0) {
            toast.success(`Imported ${result.created.length} vehicle${result.created.length === 1 ? "" : "s"}`);
            reset();
            onOpenChange(false);
          } else {
            toast.warning(`Imported ${result.created.length}, ${result.errors.length} row(s) need fixing`);
            const byIndex: Record<number, string> = {};
            // Server errors index into the rows we submitted (validRows), so map back to original row indices.
            const validRowOriginalIndex = rows.map((r, i) => (r.clientError ? -1 : i)).filter((i) => i !== -1);
            for (const e of result.errors) {
              const originalIndex = validRowOriginalIndex[e.index];
              if (originalIndex !== undefined) byIndex[originalIndex] = e.error;
            }
            setRowErrors(byIndex);
          }
        },
        onError: (err: any) => toast.error(err.message || "Bulk import failed"),
      },
    );
  };

  const validCount = rows.filter((r) => !r.clientError).length;
  const invalidCount = rows.length - validCount;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) reset(); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-[720px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk Upload Fleet</DialogTitle>
          <DialogDescription>
            Onboard a partner's fleet in one shot. Paste a CSV export -- every row is added as a vehicle owned by the partner you select below.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="bulk-partner">Partner</Label>
            <Select value={partnerId} onValueChange={setPartnerId}>
              <SelectTrigger id="bulk-partner"><SelectValue placeholder="Select which partner owns these vehicles" /></SelectTrigger>
              <SelectContent>
                {partners.length === 0 && <SelectItem value="none" disabled>No partners yet -- add one first</SelectItem>}
                {partners.map((p) => (
                  <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="bulk-csv">Fleet CSV</Label>
              <button
                type="button"
                className="text-xs text-primary underline"
                onClick={() => setCsvText(SAMPLE_CSV)}
              >
                Use sample CSV
              </button>
            </div>
            <Textarea
              id="bulk-csv"
              rows={8}
              className="font-mono text-xs"
              placeholder={`code,category,licensePlate,dailyRate,batteryPercent,ratePlanId\nPTR-CAR-001,car,PJ-8841,55,,`}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              Required columns: <span className="font-mono">code</span>, <span className="font-mono">category</span> ({CATEGORIES.join(" / ")}).
              Optional: <span className="font-mono">licensePlate</span>, <span className="font-mono">dailyRate</span>, <span className="font-mono">batteryPercent</span>, <span className="font-mono">ratePlanId</span>.
              Status starts "available", locked, ownership "partner". Location defaults to the fleet's current center if not set later.
            </p>
            <Button type="button" variant="outline" size="sm" className="gap-2" onClick={handleParse} disabled={!csvText.trim()}>
              <Upload size={14} /> Preview rows
            </Button>
          </div>

          {headerError && (
            <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 rounded-md p-3">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {headerError}
            </div>
          )}

          {rows.length > 0 && !headerError && (
            <div className="space-y-2">
              <div className="flex items-center gap-3 text-sm">
                <span className="flex items-center gap-1 text-emerald-700"><CheckCircle2 size={14} /> {validCount} ready</span>
                {invalidCount > 0 && (
                  <span className="flex items-center gap-1 text-destructive"><AlertCircle size={14} /> {invalidCount} need fixing</span>
                )}
              </div>
              <div className="border rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                <Table>
                  <TableHeader className="bg-muted/50 sticky top-0">
                    <TableRow>
                      <TableHead className="w-28">Code</TableHead>
                      <TableHead className="w-28">Category</TableHead>
                      <TableHead>Plate</TableHead>
                      <TableHead>Daily Rate</TableHead>
                      <TableHead>Issue</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => {
                      const error = r.clientError || rowErrors[i];
                      return (
                        <TableRow key={i} className={error ? "bg-destructive/5" : ""}>
                          <TableCell className="font-mono text-xs">{r.code || "—"}</TableCell>
                          <TableCell className="text-xs">{r.category ? LABELS.vehicleCategory[r.category] : "—"}</TableCell>
                          <TableCell className="text-xs font-mono">{r.licensePlate || "—"}</TableCell>
                          <TableCell className="text-xs">{r.dailyRate != null ? `$${r.dailyRate}` : "—"}</TableCell>
                          <TableCell className="text-xs text-destructive">{error || ""}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {createdCount !== null && Object.keys(rowErrors).length > 0 && (
            <p className="text-xs text-muted-foreground">
              {createdCount} vehicle(s) were imported already -- fix the rows above and re-preview/submit to retry just those.
            </p>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button type="button" variant="outline" onClick={() => { reset(); onOpenChange(false); }}>Cancel</Button>
          <Button type="button" onClick={handleSubmit} disabled={bulkMut.isPending || validCount === 0}>
            {bulkMut.isPending ? "Importing..." : `Import ${validCount || ""} Vehicle${validCount === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
