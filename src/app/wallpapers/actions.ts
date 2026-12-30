"use server";

import { revalidatePath } from "next/cache";
import { requireHousehold } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { PIN, wallpaperLink } from "@/lib/wallpapers";

/*
 * Living wallpapers: checking a parent's PIN, and adding or taking away a
 * wallpaper. The database checks the PIN again on every change, so the
 * list can't be changed without it, whatever the screen does.
 */

export async function checkParentPin(pin: string): Promise<boolean> {
  await requireHousehold();
  if (!PIN.test(pin)) return false;
  const supabase = await createClient();
  const { data } = await supabase.rpc("verify_parent_pin", { pin });
  return data === true;
}

/** What YouTube says about a link, if it can be reached from here. */
type Found = { video: string | null; channel: string | null; title: string | null; live: boolean; embeddable: boolean | null };

const YT = "https://www.youtube.com";

async function page(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "Accept-Language": "en" }, cache: "no-store", signal: AbortSignal.timeout(6000) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

async function oEmbed(video: string): Promise<{ title: string | null; blocked: boolean }> {
  try {
    const res = await fetch(`${YT}/oembed?format=json&url=${encodeURIComponent(`${YT}/watch?v=${video}`)}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (res.status === 401 || res.status === 403) return { title: null, blocked: true };
    if (!res.ok) return { title: null, blocked: false };
    const data = (await res.json()) as { title?: unknown };
    return { title: typeof data.title === "string" ? data.title : null, blocked: false };
  } catch {
    return { title: null, blocked: false };
  }
}

const unescape = (s: string) => s.replace(/\\u0026/g, "&").replace(/\\"/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');

/** Looks a pasted link up: which video or channel, its name, whether it's live and whether it may play outside YouTube. */
export async function lookUpWallpaper(link: string): Promise<{ ok: true; found: Found } | { ok: false; problem: string }> {
  await requireHousehold();
  const parsed = wallpaperLink(link);
  if (!parsed) return { ok: false, problem: "That doesn't look like a YouTube video or channel link." };

  if ("video" in parsed) {
    // YouTube's oEmbed gives the title, and says no (401) when a video may not play outside YouTube.
    const [oembed, html] = await Promise.all([oEmbed(parsed.video), page(`${YT}/watch?v=${parsed.video}`)]);
    const title = oembed.title ?? (html ? (/<meta name="title" content="([^"]*)"/.exec(html)?.[1] ?? null) : null);
    const embeddable = oembed.blocked || (html && /"playableInEmbed":false/.test(html)) ? false : html && /"playableInEmbed":true/.test(html) ? true : null;
    return {
      ok: true,
      found: {
        video: parsed.video,
        channel: null,
        title: title ? unescape(title) : null,
        live: html ? /"isLive":true/.test(html) || /"isLiveContent":true/.test(html) : false,
        embeddable,
      },
    };
  }

  // A channel: by its id, or its @name, which only YouTube can turn into the id.
  const html = await page("channel" in parsed ? `${YT}/channel/${parsed.channel}` : `${YT}/${encodeURIComponent(parsed.handle)}`);
  const channel = "channel" in parsed ? parsed.channel : html ? (/"externalId":"(UC[A-Za-z0-9_-]{22})"/.exec(html)?.[1] ?? /channel\/(UC[A-Za-z0-9_-]{22})/.exec(html)?.[1] ?? null) : null;
  if (!channel) return { ok: false, problem: html ? "Couldn't find that channel on YouTube." : "YouTube couldn't be reached to look up that channel. Paste the link of the live video instead." };
  const title = html ? (/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1] ?? null) : null;
  return { ok: true, found: { video: null, channel, title: title ? unescape(title) : null, live: true, embeddable: null } };
}

export async function addWallpaper(input: { pin: string; name: string; icon: string | null; video: string | null; channel: string | null; live: boolean }): Promise<{ ok: true } | { ok: false; problem: string }> {
  await requireHousehold();
  const name = input.name.trim();
  if (!name) return { ok: false, problem: "Give it a name." };
  if (name.length > 40) return { ok: false, problem: "That name is too long (40 letters at most)." };
  if (!input.video === !input.channel) return { ok: false, problem: "Paste a YouTube link first." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_wallpaper", {
    pin: input.pin,
    wallpaper_name: name,
    wallpaper_icon: input.icon ?? "",
    video: input.video as string,
    channel: input.channel as string,
    is_live: input.live,
  });
  if (error) return { ok: false, problem: /wrong pin/.test(error.message) ? "That PIN didn't work. Start again." : "Couldn't add it. Try again." };
  revalidatePath("/wallpapers");
  return { ok: true };
}

export async function removeWallpaper(pin: string, id: string): Promise<{ ok: true } | { ok: false; problem: string }> {
  await requireHousehold();
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_wallpaper", { pin, wallpaper_id: id });
  if (error) return { ok: false, problem: /wrong pin/.test(error.message) ? "That PIN didn't work." : "Couldn't take it away. Try again." };
  revalidatePath("/wallpapers");
  return { ok: true };
}
