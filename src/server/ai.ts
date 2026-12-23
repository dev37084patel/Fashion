import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { ensureSeeded } from '../db/seed.ts';
import { aiGenerations, products } from '../db/schema.ts';
import { optionalAuth, requireAdmin, type AuthRequest } from '../middleware/auth.ts';
import { ai, extractAiError, hasGeminiKey } from '../lib/gemini.ts';
import { hydrateProducts } from './catalog.ts';

export const aiRouter = Router();

const stylistSchema = z.object({
  occasion: z.string().trim().min(2).max(60),
  budgetInr: z.number().int().min(1000).max(500000),
  preferredColors: z.array(z.string().trim().max(30)).max(6).default([]),
  preferences: z.string().trim().max(600).default(''),
  gender: z.enum(['all', 'men', 'women', 'kids']).default('all'),
});

aiRouter.post('/stylist', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(503).json({ error: 'Gemini AI key is not configured. Check Settings > Secrets.' });
      return;
    }
    const parsed = stylistSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete your styling preferences.' });
      return;
    }

    await ensureSeeded();
    const allProducts = await db.select().from(products);
    const hydrated = await hydrateProducts(allProducts);
    const catalogBrief = hydrated.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category?.slug ?? 'other',
      subcategory: p.subcategory,
      priceInr: p.discountPriceInr ?? p.priceInr,
      colors: p.availableColors,
      occasions: p.occasions ?? [],
    }));

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are KALA Senior Fashion Stylist. Select REAL product IDs exclusively from the provided catalog JSON to compose a refined, cohesive monochrome or tonal outfit matching the occasion, budget, and preferred colors. Respond concisely in structured JSON.',
      input: `Client brief:
Occasion: ${parsed.data.occasion}
Budget: INR ${parsed.data.budgetInr}
Audience: ${parsed.data.gender}
Preferred colors: ${parsed.data.preferredColors.join(', ') || 'Monochrome neutrals'}
Notes: ${parsed.data.preferences || 'Timeless architectural tailoring'}

Available live store catalog:
${JSON.stringify(catalogBrief)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            outfitTitle: { type: 'string' },
            stylingNote: { type: 'string' },
            colorPalette: { type: 'array', items: { type: 'string' } },
            recommendedProductIds: { type: 'array', items: { type: 'integer' } },
            stylingTips: { type: 'array', items: { type: 'string' } },
          },
          required: ['outfitTitle', 'stylingNote', 'recommendedProductIds', 'stylingTips'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const result = JSON.parse(raw) as {
      outfitTitle: string;
      stylingNote: string;
      colorPalette?: string[];
      recommendedProductIds: number[];
      stylingTips: string[];
    };

    const selectedIds = new Set(result.recommendedProductIds ?? []);
    const matchedProducts = hydrated.filter((p) => selectedIds.has(p.id));
    const totalOutfitInr = matchedProducts.reduce(
      (sum, p) => sum + (p.discountPriceInr ?? p.priceInr),
      0,
    );

    await db.insert(aiGenerations).values({
      userId: req.dbUser?.id ?? null,
      kind: 'stylist',
      prompt: `${parsed.data.occasion} · INR ${parsed.data.budgetInr} · ${parsed.data.preferences}`,
      resultJson: { outfitTitle: result.outfitTitle, productIds: matchedProducts.map((p) => p.id) },
    });

    res.json({
      outfitTitle: result.outfitTitle,
      stylingNote: result.stylingNote,
      colorPalette: result.colorPalette ?? ['Obsidian', 'Ivory', 'Charcoal'],
      stylingTips: result.stylingTips ?? [],
      products: matchedProducts,
      totalOutfitInr,
    });
  } catch (error) {
    console.error('AI Stylist error:', error);
    const mapped = extractAiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const outfitSchema = z.object({
  occasion: z.enum(['Wedding', 'Party', 'College', 'Office', 'Casual', 'Travel']),
  gender: z.enum(['all', 'men', 'women', 'kids']).default('all'),
});

aiRouter.post('/outfit', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(503).json({ error: 'Gemini AI key is not configured. Check Settings > Secrets.' });
      return;
    }
    const parsed = outfitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a valid occasion.' });
      return;
    }
    await ensureSeeded();
    const allProducts = await db.select().from(products);
    const hydrated = await hydrateProducts(allProducts);
    const catalogBrief = hydrated.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category?.slug,
      subcategory: p.subcategory,
      priceInr: p.discountPriceInr ?? p.priceInr,
      occasions: p.occasions,
    }));

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You curate complete head-to-toe fashion outfits exclusively using product IDs from the provided store catalog. Pair apparel with footwear and accessories whenever possible.',
      input: `Generate 2 distinct complete outfits for occasion "${parsed.data.occasion}" (preference: ${parsed.data.gender}). Catalog: ${JSON.stringify(catalogBrief)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            outfits: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  mood: { type: 'string' },
                  productIds: { type: 'array', items: { type: 'integer' } },
                },
                required: ['title', 'mood', 'productIds'],
              },
            },
          },
          required: ['outfits'],
        },
      },
    });

    const parsedOut = JSON.parse(interaction.output_text?.trim() || '{"outfits":[]}') as {
      outfits: Array<{ title: string; mood: string; productIds: number[] }>;
    };

    const hydratedOutfits = (parsedOut.outfits ?? []).map((o) => {
      const set = new Set(o.productIds);
      const items = hydrated.filter((p) => set.has(p.id));
      return {
        title: o.title,
        mood: o.mood,
        products: items,
        totalInr: items.reduce((s, p) => s + (p.discountPriceInr ?? p.priceInr), 0),
      };
    });

    res.json({ occasion: parsed.data.occasion, outfits: hydratedOutfits });
  } catch (error) {
    console.error('AI outfit generator error:', error);
    const mapped = extractAiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

aiRouter.post('/smart-search', async (req, res) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!query) {
      res.status(400).json({ error: 'Enter a search phrase.' });
      return;
    }
    await ensureSeeded();
    const allProducts = await db.select().from(products);
    const hydrated = await hydrateProducts(allProducts);

    if (!hasGeminiKey()) {
      const q = query.toLowerCase();
      const fallback = hydrated.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.subcategory.toLowerCase().includes(q) ||
          (p.category?.slug ?? '').includes(q) ||
          p.availableColors.some((c) => c.toLowerCase().includes(q)),
      );
      res.json({ summary: `Showing keyword matches for "${query}"`, products: fallback });
      return;
    }

    const catalogBrief = hydrated.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category?.slug,
      subcategory: p.subcategory,
      priceInr: p.discountPriceInr ?? p.priceInr,
      colors: p.availableColors,
      occasions: p.occasions,
    }));

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a smart fashion search engine. Interpret natural language queries (colors, price ranges, occasions, garments) and return matching product IDs strictly from the catalog JSON.',
      input: `Query: "${query}"\nCatalog: ${JSON.stringify(catalogBrief)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            productIds: { type: 'array', items: { type: 'integer' } },
          },
          required: ['summary', 'productIds'],
        },
      },
    });

    const parsedOut = JSON.parse(interaction.output_text?.trim() || '{"summary":"","productIds":[]}') as {
      summary: string;
      productIds: number[];
    };
    const set = new Set(parsedOut.productIds ?? []);
    res.json({
      summary: parsedOut.summary,
      products: hydrated.filter((p) => set.has(p.id)),
    });
  } catch (error) {
    console.error('AI smart search failed:', error);
    const mapped = extractAiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const generateImageSchema = z.object({
  prompt: z.string().trim().min(6).max(600),
  view: z.enum(['studio', 'front_back', 'colorway', 'editorial', 'promo']).default('studio'),
  aspectRatio: z.enum(['1:1', '3:4', '4:3', '16:9']).default('3:4'),
});

aiRouter.post('/generate-image', requireAdmin, async (req: AuthRequest, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(503).json({ error: 'Gemini AI key is not configured. Check Settings > Secrets.' });
      return;
    }
    const parsed = generateImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a descriptive product image prompt.' });
      return;
    }

    const viewPrefix: Record<string, string> = {
      studio: 'Minimalist luxury studio product photography on pale stone alabaster backdrop, soft diffused side lighting, crisp shadow:',
      front_back: 'Editorial studio diptych showing front and back tailoring views of garment on clean neutral white background:',
      colorway: 'High-fashion commercial studio garment photography showcasing refined monochrome colorway variations:',
      editorial: 'High-contrast international fashion lookbook photography featuring model in architectural concrete setting:',
      promo: 'Cinematic minimalist luxury fashion campaign banner composition, wide framing, overcast natural light:',
    };

    const fullPrompt = `${viewPrefix[parsed.data.view]} ${parsed.data.prompt}. No text, no watermarks, no logos.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      input: fullPrompt,
      response_format: {
        type: 'image',
        aspect_ratio: parsed.data.aspectRatio,
      },
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      res.status(502).json({ error: 'No image was returned by the model. Please adjust your prompt or verify your paid Gemini key.' });
      return;
    }

    const mimeType = img.mime_type || 'image/png';
    const dataUrl = `data:${mimeType};base64,${img.data}`;

    await db.insert(aiGenerations).values({
      userId: req.dbUser?.id ?? null,
      kind: 'image',
      prompt: fullPrompt,
      resultJson: { mimeType, view: parsed.data.view },
    });

    res.json({ imageUrl: dataUrl, mimeType, prompt: fullPrompt });
  } catch (error) {
    console.error('AI image generation error:', error);
    const mapped = extractAiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const tryOnSchema = z.object({
  userImageBase64: z.string().min(100).max(8_000_000),
  userImageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  productId: z.number().int().positive(),
  notes: z.string().trim().max(300).optional().default(''),
});

aiRouter.post('/try-on', optionalAuth, async (req: AuthRequest, res) => {
  try {
    if (!hasGeminiKey()) {
      res.status(503).json({
        error: 'Gemini AI key is not configured for Virtual Try-On. Check Settings > Secrets.',
      });
      return;
    }
    const parsed = tryOnSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Upload a valid JPG/PNG/WebP portrait (under 5 MB) and select a garment.' });
      return;
    }

    await ensureSeeded();
    const allProducts = await db.select().from(products);
    const hydrated = await hydrateProducts(allProducts);
    const target = hydrated.find((p) => p.id === parsed.data.productId);
    if (!target) {
      res.status(404).json({ error: 'Selected garment not found.' });
      return;
    }

    const cleanBase64 = parsed.data.userImageBase64.replace(/^data:image\/[a-zA-Z]+;base64,/, '');
    const prompt = `Photorealistic virtual fashion try-on edit: Keep the person's face, pose, body proportions, and lighting authentic, and naturally dress them in "${target.name}" (${target.brand}, ${target.subcategory}, color ${target.availableColors[0] ?? 'black'}). Description: ${target.description}. ${parsed.data.notes ? `Styling note: ${parsed.data.notes}` : ''} Maintain studio fashion realism with crisp fabric folds and natural shadows.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      input: [
        {
          type: 'image',
          mime_type: parsed.data.userImageMimeType,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      response_format: {
        type: 'image',
      },
      store: false,
    });

    const edited = interaction.output_image;
    if (!edited?.data) {
      res.status(502).json({
        error: 'The virtual try-on model did not return a preview image. Try a clear front-facing photo or verify your billing-enabled Gemini API key.',
      });
      return;
    }

    const mimeType = edited.mime_type || 'image/png';
    res.json({
      previewUrl: `data:${mimeType};base64,${edited.data}`,
      product: { id: target.id, name: target.name, brand: target.brand },
    });
  } catch (error) {
    console.error('Virtual try-on error:', error);
    const mapped = extractAiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
