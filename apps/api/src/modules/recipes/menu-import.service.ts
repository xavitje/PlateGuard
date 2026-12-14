import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import {
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  DrinkImportProposal,
  MenuImportInput,
  MenuImportProposal,
} from '@plateguard/contracts';
import { cleanIngredientName, missingAllergens, vagueIngredient } from '@plateguard/domain';
import { z } from 'zod';

const PROMPT = `These are photos or a PDF of a restaurant menu. Read every dish on it.

For each dish:
- name and nameNl: the dish in English and in Dutch. The one in the menu's language exactly as
  written on the menu; the other a plain translation.
- category: the menu section it is under (for example "Voorgerechten"), or null.
- priceCents: the price in euro cents, or null when there is none.
- description: the menu text under the dish, or null.
- components: the parts a cook plates separately (for example "steak", "fries", "pepper sauce"),
  each with its likely ingredients. Use the menu text first; fill in what a typical recipe for
  this dish uses. Keep ingredient names short and generic ("butter", "wheat flour").
- An ingredient is one product, without how it is cooked: "paprika", not "geroosterde paprika";
  "salmon", not "smoked salmon". Never a kind of food such as "zuivel", "dairy", "nuts" or "sauce":
  name what it is ("cream cheese", "cashew") or, for a sauce, its ingredients. A herb the menu names
  is its own ingredient ("coriander"); an unnamed mix of herbs or spices is "Herbs" / "Kruiden".
- Every component and ingredient also has name (English) and nameNl (Dutch): "Butter" and
  "Roomboter", "Fries" and "Friet".
- For each ingredient, the allergens it contains and may contain, using only the codes given.
  When unsure whether an ingredient contains an allergen, list it under contains: a kitchen will
  check every allergen by hand, and a missed allergen is worse than an extra one.

Skip drinks unless the menu is only drinks. Do not invent dishes that are not on the menu.`;

const DRINKS_PROMPT = `These are photos or a PDF of a restaurant's drinks menu. Read every drink on it.

For each drink:
- name and nameNl: the drink in English and in Dutch. The one in the menu's language exactly as
  written on the menu; the other a plain translation. A brand stays as it is ("Coca-Cola").
- category: the menu section it is under (for example "Frisdranken", "Bieren", "Wijnen"), or null.
- priceCents: the price in euro cents, or null when there is none. A drink sold by the glass and
  by the bottle is two drinks ("Huiswijn rood, glas" and "Huiswijn rood, fles").
- vatRate: Dutch btw in the price: 21 for anything with alcohol (beer, wine, spirits, cocktails),
  9 for everything else (soft drinks, juice, coffee, tea, water, alcohol-free beer up to 0.5%).

Skip food. Do not invent drinks that are not on the menu.`;

/** Turns a photo or PDF of a menu into dishes for the owner to check. Saves nothing. */
@Injectable()
export class MenuImportService {
  async extract(input: MenuImportInput, allergenCodes: string[]): Promise<MenuImportProposal> {
    const codes = z.enum(allergenCodes as [string, ...string[]]);
    const Output = z.object({
      dishes: z.array(
        z.object({
          name: z.string(),
          nameNl: z.string(),
          category: z.string().nullable(),
          priceCents: z.number().int().nullable(),
          description: z.string().nullable(),
          components: z.array(
            z.object({
              name: z.string(),
              nameNl: z.string(),
              ingredients: z.array(
                z.object({
                  name: z.string(),
                  nameNl: z.string(),
                  contains: z.array(codes),
                  mayContain: z.array(codes),
                }),
              ),
            }),
          ),
        }),
      ),
    });
    const { dishes } = await this.read(
      input,
      `${PROMPT}\n\nAllergen codes: ${allergenCodes.join(', ')}`,
      Output,
    );
    return { dishes: dishes.map(tidy).filter((d) => d.name && d.components.length) };
  }

  /** Every drink on a drinks menu, with its price and btw rate. */
  async extractDrinks(input: MenuImportInput): Promise<DrinkImportProposal> {
    const Output = z.object({
      drinks: z.array(
        z.object({
          name: z.string(),
          nameNl: z.string(),
          category: z.string().nullable(),
          priceCents: z.number().int().nullable(),
          vatRate: z.union([z.literal(0), z.literal(9), z.literal(21)]),
        }),
      ),
    });
    const { drinks } = await this.read(input, DRINKS_PROMPT, Output);
    const cut = (s: string) => s.trim().slice(0, 120);
    return {
      drinks: drinks
        .map((d) => ({
          name: cut(d.name) || cut(d.nameNl),
          nameNl: cut(d.nameNl) || null,
          category: d.category ? cut(d.category) || null : null,
          priceCents:
            d.priceCents !== null && d.priceCents >= 0 && d.priceCents <= 1_000_000
              ? d.priceCents
              : null,
          vatRate: d.vatRate,
        }))
        .filter((d) => d.name),
    };
  }

  private async read<T>(input: MenuImportInput, prompt: string, Output: z.ZodType<T>): Promise<T> {
    if (!process.env.ANTHROPIC_API_KEY)
      throw new ServiceUnavailableException({ code: 'MENU_IMPORT_NOT_CONFIGURED' });
    const client = new Anthropic();
    // Streamed: a long menu can take minutes, past the SDK's non-streaming timeout guard.
    const message = await client.messages
      .stream({
        model: 'claude-opus-5-5',
        max_tokens: 32000,
        output_config: { effort: 'low', format: zodOutputFormat(Output) },
        messages: [
          {
            role: 'user',
            content: [
              ...input.files.map((f) =>
                f.mediaType === 'application/pdf'
                  ? ({
                      type: 'document',
                      source: { type: 'base64', media_type: f.mediaType, data: f.data },
                    } as const)
                  : ({
                      type: 'image',
                      source: { type: 'base64', media_type: f.mediaType, data: f.data },
                    } as const),
              ),
              { type: 'text', text: prompt },
            ],
          },
        ],
      })
      .finalMessage()
      .catch((e: unknown) => {
        if (e instanceof Anthropic.APIError)
          throw new UnprocessableEntityException({
            code: 'MENU_IMPORT_FAILED',
            details: { status: e.status },
          });
        throw e;
      });
    const text = message.content.find((b) => b.type === 'text')?.text;
    const parsed =
      message.stop_reason === 'end_turn' && text ? Output.safeParse(JSON.parse(text)) : null;
    if (!parsed?.success)
      throw new UnprocessableEntityException({
        code: 'MENU_IMPORT_FAILED',
        details: { stopReason: message.stop_reason },
      });
    return parsed.data;
  }
}

/** Fits the AI's answer to what the recipe forms accept (names up to 120 characters). */
function tidy(d: MenuImportProposal['dishes'][number]) {
  const cut = (s: string) => s.trim().slice(0, 120);
  const nl = (s?: string | null) => (s && cut(s)) || null;
  return {
    name: cut(d.name),
    nameNl: nl(d.nameNl),
    category: d.category ? cut(d.category) || null : null,
    priceCents:
      d.priceCents !== null && d.priceCents >= 0 && d.priceCents <= 1_000_000 ? d.priceCents : null,
    description: d.description?.trim() || null,
    components: d.components
      .map((c) => ({
        name: cut(c.name),
        nameNl: nl(c.nameNl),
        ingredients: c.ingredients
          .map((i) =>
            withLibrary({
              name: cut(cleanIngredientName(i.name)),
              nameNl: nl(i.nameNl && cleanIngredientName(i.nameNl)),
              contains: [...new Set(i.contains)],
              mayContain: [...new Set(i.mayContain)],
            }),
          )
          .filter((i) => i.name),
      }))
      .filter((c) => c.name)
      .slice(0, 30),
  };
}

/**
 * The ingredient library adds what the AI missed: couscous gets gluten even if it forgot. A kind of
 * food it still named ("zuivel") gets the strictest allergens: milk.
 */
function withLibrary<
  T extends { name: string; nameNl: string | null; contains: string[]; mayContain: string[] },
>(i: T) {
  // Checked by both names: "Couscous" and "Couscous", but also "Flour" and "Bloem".
  const missing = missingAllergens(i);
  const vague = vagueIngredient(i.name) ??
    vagueIngredient(i.nameNl ?? '') ?? { contains: [], mayContain: [] };
  const contains = [...new Set([...i.contains, ...missing.contains, ...vague.contains])];
  const mayContain = [...new Set([...i.mayContain, ...missing.mayContain, ...vague.mayContain])];
  return { ...i, contains, mayContain: mayContain.filter((c) => !contains.includes(c)) };
}
