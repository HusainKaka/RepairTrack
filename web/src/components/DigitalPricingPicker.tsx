import { useState } from "react";
import { Alert, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import catalog from "../data/hts-pricing.json";

export interface CatalogCharge { description: string; unitPrice: string; quantity: string }
interface Props { onSelect(charge: CatalogCharge): void; }
const money = (price: number) => "KSh " + price.toLocaleString("en-KE");

export function DigitalPricingPicker({ onSelect }: Props) {
  const [service, setService] = useState("");
  const [packageId, setPackageId] = useState("");
  const [hosting, setHosting] = useState("");
  const [extra, setExtra] = useState("");
  const [pages, setPages] = useState("1");
  const family = catalog.families.find(item => item.id === service);
  const plan = family?.plans.find(item => item.id === packageId);
  const existing = service === "existing";
  const seo = catalog.seo.find(item => item.id === packageId);
  const selected = plan ?? seo;
  const extras = catalog.addons.filter(item =>
    (item.id !== "extraPages" || (["website", "store"].includes(service) && plan?.pages !== null))
    && (item.id !== "restoration" || existing)
    && (item.id !== "gbp" || (existing ? seo?.id === "setup" || !seo : plan?.seo === "setup")));
  const extraItem = extras.find(item => item.id === extra);
  const add = (name: string, price: number, annual = false, quantity = "1") => onSelect({
    description: name + (annual ? " · Annual service, 1 year" : " · One-off"),
    unitPrice: String(price), quantity,
  });
  return <Stack spacing={2} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 2 }}>
    <Typography variant="subtitle1">HTS service pricing</Typography>
    <Typography variant="caption" color="text.secondary">Prices from the HTS quote catalog. Adjust the agreed invoice price after adding a charge. Annual selections charge one year.</Typography>
    <TextField select label="Service" value={service} onChange={event => {
      setService(event.target.value); setPackageId(""); setHosting(""); setExtra("");
    }}>
      <MenuItem value="">Select service</MenuItem>
      {catalog.families.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
      <MenuItem value="existing">Existing project / SEO / restoration</MenuItem>
    </TextField>
    {(family || existing) && <>
      <TextField select label={existing ? "SEO package (optional)" : "Package"} value={packageId} onChange={event => { setPackageId(event.target.value); setExtra(""); }}>
        <MenuItem value="">Select package</MenuItem>
        {(family?.plans ?? catalog.seo).map(item => <MenuItem key={item.id} value={item.id}>
          {item.name} · {"starting" in item && item.starting ? "From " : ""}{money(item.price)}{"billing" in item && item.billing === "annual" ? "/year" : ""}
        </MenuItem>)}
      </TextField>
      {selected && <>
        <Typography variant="body2">{selected.included.join(" · ")}</Typography>
        <Typography variant="caption" color="text.secondary">Outside package scope — {selected.excluded.join(" · ")}</Typography>
        {"starting" in selected && selected.starting && <Alert severity="info">Starting price. Confirm the agreed scope and edit the unit price before issuing.</Alert>}
        <Button onClick={() => add(selected.name, selected.price, "billing" in selected && selected.billing === "annual")}>Use package charge</Button>
      </>}
      {family && <><TextField select label="Hosting (optional)" value={hosting} onChange={event => setHosting(event.target.value)}>
        <MenuItem value="">No hosting selected</MenuItem>
        {catalog.hosting.filter(item => item.families.includes(service)).map(item => <MenuItem key={item.id} value={item.id}>{item.name} · {money(item.price)}/year</MenuItem>)}
      </TextField>
      {hosting && <><Typography variant="caption">{catalog.hosting.find(item => item.id === hosting)?.description}</Typography><Button onClick={() => {
        const item = catalog.hosting.find(value => value.id === hosting);
        if (item) add(item.name, item.price, true);
      }}>Use hosting charge</Button></>}</>}
      <TextField select label="Add-on (optional)" value={extra} onChange={event => setExtra(event.target.value)}>
        <MenuItem value="">Select add-on</MenuItem>
        {extras.map(item => <MenuItem key={item.id} value={item.id}>{item.name} · {money(item.price)}{item.billing === "annual" ? "/year" : ""}</MenuItem>)}
      </TextField>
      {extraItem && <>
        <Typography variant="caption">{extraItem.description}</Typography>
        {extraItem.id === "domain" && hosting && <Alert severity="warning">Domain is included in hosting. Add this charge only for a separately agreed registration.</Alert>}
        {extraItem.id === "extraPages" && <TextField label="Additional pages" type="number" value={pages} onChange={event => setPages(event.target.value)} slotProps={{ htmlInput: { min: 1, max: 50, step: 1 } }} />}
        <Button disabled={extraItem.id === "extraPages" && (!Number.isInteger(Number(pages)) || Number(pages) < 1 || Number(pages) > 50)}
          onClick={() => add(extraItem.name, extraItem.price, extraItem.billing === "annual", extraItem.id === "extraPages" ? pages : "1")}>Use add-on charge</Button>
      </>}
    </>}
  </Stack>;
}
