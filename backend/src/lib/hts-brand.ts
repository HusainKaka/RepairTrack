import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { env } from "../config/env.js";

export const htsSocial = [
  ["Instagram", "instagram.png", "https://www.instagram.com/husainitechsolutions/"],
  ["WhatsApp", "whatsapp.png", "https://wa.me/254798114222"],
  ["LinkedIn", "linkedin.png", "https://www.linkedin.com/in/husain-kaka-022a6a1b4/"],
  ["Fiverr", "fiverr.png", "https://www.fiverr.com/husainkaka772"],
] as const;

const htsAddress = "husain@husainitechsolutions.com";
export const htsMailbox = {
  from: "Husaini Tech Solutions <" + htsAddress + ">",
  replyTo: env.HTS_REPLY_TO ?? htsAddress,
};

export function isHtsBusiness(business: { name: string; email: string }) {
  return business.name.trim().toLowerCase() === "husaini tech solutions"
    && business.email.trim().toLowerCase().endsWith("@husainitechsolutions.com");
}

export const htsAsset = (file: string) => readFile(new URL("../../assets/hts/" + file, import.meta.url)).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; return readFile(resolve(process.cwd(), "assets", "hts", file)); });

export async function htsAttachments() {
  return Promise.all(["letterhead.png", ...htsSocial.map(([, file]) => file)].map(async filename => ({
    filename, content: await htsAsset(filename), contentType: "image/png", cid: filename + "@repairtrack.hts",
  })));
}
