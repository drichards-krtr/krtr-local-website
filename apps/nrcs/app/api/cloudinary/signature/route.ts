import {withNrcsPermissionErrors} from '@/lib/permissionErrors';
import {requireNrcsOperation} from '@/lib/permissionServer';
import { NextResponse } from "next/server";
import { requireNrcsStaff } from "@/lib/auth";
import { getCloudinaryCredentials, signCloudinaryParameters } from "@/lib/cloudinary";

export const dynamic = "force-dynamic";

function cleanEnvValue(value: string | undefined) {
  return (value || "")
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/^\[|\]$/g, "")
    .trim();
}

function parseCloudinaryConfigValue(rawValue: string | undefined, sourceName: string) {
  let value = cleanEnvValue(rawValue);
  if (!value) return {};

  value = value.replace(/^[A-Z0-9_]+\s*=\s*/i, "").trim();

  const plainCloudName = value.match(/^[a-zA-Z0-9_-]+$/);
  if (plainCloudName) {
    return { cloudName: value, source: `${sourceName} plain value` };
  }

  try {
    const parsed = new URL(value);
    if (parsed.hostname === "res.cloudinary.com") {
      const cloudName = parsed.pathname.split("/").filter(Boolean)[0];
      return {
        cloudName,
        apiKey: undefined,
        source: `${sourceName} delivery URL`,
      };
    }

    return {
      cloudName: parsed.hostname || undefined,
      apiKey: parsed.username || undefined,
      source: sourceName,
    };
  } catch {
    const cloudNameFromAtFormat = value.match(/@([^/?#]+)/)?.[1];
    if (cloudNameFromAtFormat) {
      return { cloudName: cloudNameFromAtFormat, source: `${sourceName} @ fallback` };
    }

    return { invalidCloudinaryUrl: true };
  }
}

function cloudinaryEnvPresence() {
  return {
    CLOUDINARY_CLOUD_NAME: Boolean(process.env.CLOUDINARY_CLOUD_NAME?.trim()),
    NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: Boolean(process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim()),
    CLOUDINARY_URL: Boolean(process.env.CLOUDINARY_URL?.trim()),
    CLOUDINARY_API_KEY: Boolean(process.env.CLOUDINARY_API_KEY?.trim()),
    NEXT_PUBLIC_CLOUDINARY_API_KEY: Boolean(process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY?.trim()),
    VERCEL_ENV: process.env.VERCEL_ENV || null,
  };
}

 async function nrcsPOST(request: Request) {
  await requireNrcsStaff("contributor", 'assets.create', 'api');
  await requireNrcsOperation('assets.upload');

  const body = await request.json().catch(() => ({}));
  const folder = String(body.folder || "krtr").trim() || "krtr";
  if (body.upload === true) {
    try {
      const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
      const timestamp = String(Math.floor(Date.now() / 1000));
      const originalName = String(body.fileName || "image").replace(/\.[^.]+$/, "").replace(/[|=]/g, " ").replace(/\s+/g, " ").trim().slice(0, 180) || "image";
      const parameters = {
        context: `title=${originalName}|caption=${originalName}`,
        display_name: originalName,
        filename_override: String(body.fileName || `${originalName}.png`).replace(/[|=]/g, " ").slice(0, 220),
        folder,
        timestamp,
        unique_filename: "true",
        use_filename: "true",
      };
      return NextResponse.json({
        cloudName,
        apiKey,
        folder,
        timestamp,
        parameters,
        signature: signCloudinaryParameters(parameters, apiSecret),
      }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to authorize the upload." }, { status: 500 });
    }
  }
  const directCloudConfig = parseCloudinaryConfigValue(process.env.CLOUDINARY_CLOUD_NAME, "CLOUDINARY_CLOUD_NAME");
  const publicCloudConfig = parseCloudinaryConfigValue(process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME, "NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME");
  const cloudinaryUrl = parseCloudinaryConfigValue(process.env.CLOUDINARY_URL, "CLOUDINARY_URL");

  const cloudName =
    cleanEnvValue(directCloudConfig.cloudName) ||
    cleanEnvValue(publicCloudConfig.cloudName) ||
    cleanEnvValue(cloudinaryUrl.cloudName);
  const cloudNameSource =
    directCloudConfig.source ||
    publicCloudConfig.source ||
    cloudinaryUrl.source ||
    null;
  const apiKey =
    cleanEnvValue(process.env.CLOUDINARY_API_KEY) ||
    cleanEnvValue(process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY) ||
    cleanEnvValue(directCloudConfig.apiKey) ||
    cleanEnvValue(publicCloudConfig.apiKey) ||
    cleanEnvValue(cloudinaryUrl.apiKey);

  if (!cloudName) {
    return NextResponse.json(
      {
        error:
          "Cloudinary env missing. Set CLOUDINARY_CLOUD_NAME on the NRCS Vercel project and redeploy.",
        missing: ["CLOUDINARY_CLOUD_NAME"],
        envPresence: cloudinaryEnvPresence(),
        invalidCloudinaryUrl: Boolean(directCloudConfig.invalidCloudinaryUrl || publicCloudConfig.invalidCloudinaryUrl || cloudinaryUrl.invalidCloudinaryUrl),
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    apiKey: apiKey || null,
    cloudName,
    cloudNameSource,
    folder,
  });
}

export const POST=withNrcsPermissionErrors(nrcsPOST);
