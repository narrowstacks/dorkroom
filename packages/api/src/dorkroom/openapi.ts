/**
 * OpenAPI 3.1 document builder for the public Dorkroom API.
 *
 * The request/response models are derived from the same Zod schemas the client
 * uses for runtime validation (`./schemas`), so the spec cannot drift from the
 * shapes the API actually returns. OpenAPI 3.1 is a superset of JSON Schema
 * 2020-12, which is exactly what `z.toJSONSchema` emits, so the converted
 * schemas drop straight into `components.schemas`.
 *
 * The emitted document is serialized to `api/openapi-spec.json` by
 * `scripts/generate-openapi.ts` and served by the `/openapi.json` endpoint.
 * Run `bun run openapi:generate` after changing any schema or endpoint.
 */
import { z } from 'zod';
import {
  rawCombinationSchema,
  rawDeveloperSchema,
  rawFilmSchema,
  statsSchema,
} from './schemas';

/** Contract version of the public API surface (independent of package CalVer). */
export const OPENAPI_API_VERSION = '1.0.0';

/** A JSON Schema object, as emitted by `z.toJSONSchema` and embedded verbatim. */
type ComponentSchema = z.core.JSONSchema.BaseSchema;

/** An OpenAPI Reference Object (`{ $ref: '#/components/...' }`). */
interface ReferenceObject {
  $ref: string;
}

/** An OpenAPI Parameter Object for a query or header parameter. */
interface ParameterObject {
  name: string;
  in: 'header' | 'query';
  description: string;
  required: boolean;
  deprecated?: boolean;
  schema: ComponentSchema;
}

/** An OpenAPI Response Object with an optional JSON body. */
interface ResponseObject {
  description: string;
  content?: {
    'application/json': { schema: ComponentSchema | ReferenceObject };
  };
}

/** An OpenAPI Security Scheme Object for the `X-API-Key` header. */
interface ApiKeySecurityScheme {
  type: 'apiKey';
  in: 'header';
  name: string;
  description: string;
}

/** A single read-only GET operation. */
interface OperationObject {
  tags: string[];
  operationId: string;
  summary: string;
  description?: string;
  parameters: (ParameterObject | ReferenceObject)[];
  responses: Record<string, ResponseObject>;
}

/** The OpenAPI 3.1 Document Object this builder emits. */
export interface OpenApiDocument {
  openapi: string;
  jsonSchemaDialect: string;
  info: {
    title: string;
    version: string;
    description: string;
    license: { name: string };
    contact: { name: string; url: string; email: string };
  };
  servers: { url: string; description: string }[];
  security: Record<string, string[]>[];
  tags: { name: string; description: string }[];
  paths: Record<string, { get: OperationObject }>;
  components: {
    securitySchemes: Record<string, ApiKeySecurityScheme>;
    parameters: Record<string, ParameterObject>;
    schemas: Record<string, ComponentSchema>;
  };
}

/**
 * Convert a Zod schema to a JSON Schema suitable for embedding under
 * `components.schemas`. The top-level `$schema` dialect marker is stripped —
 * the dialect is declared once on the OpenAPI document via `jsonSchemaDialect`.
 */
function toComponentSchema(schema: z.core.$ZodType): ComponentSchema {
  const jsonSchema = z.toJSONSchema(schema, { target: 'draft-2020-12' });
  delete jsonSchema.$schema;
  return jsonSchema;
}

/** A `{ data: [...], count?: number }` envelope referencing an item schema. */
function listEnvelope(itemRef: string, description: string): ComponentSchema {
  return {
    type: 'object',
    description,
    properties: {
      data: {
        type: 'array',
        items: { $ref: `#/components/schemas/${itemRef}` },
      },
      count: {
        type: 'integer',
        description: 'Total number of matching records (when available).',
      },
    },
    required: ['data'],
  };
}

/** Reusable JSON error response body returned by the handler wrapper. */
const errorResponseSchema: ComponentSchema = {
  type: 'object',
  description:
    'Standard error envelope. `requestId` is always present and should be ' +
    'quoted when reporting issues.',
  properties: {
    error: { type: 'string', description: 'Short, stable error label.' },
    message: {
      type: 'string',
      description: 'Human-readable explanation (omitted for some errors).',
    },
    code: {
      type: 'string',
      description: 'Machine-readable code for auth/rate-limit failures.',
    },
    requestId: {
      type: 'string',
      format: 'uuid',
      description: 'Unique identifier for this request, echoed in server logs.',
    },
  },
  required: ['error', 'requestId'],
};

/** Build the `responses` map for an endpoint, merging a 200 with shared errors. */
function withErrorResponses(ok: ResponseObject) {
  const errorRef = {
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ErrorResponse' },
      },
    },
  };
  return {
    '200': ok,
    '400': { description: 'Invalid request parameter.', ...errorRef },
    '401': {
      description: 'Missing or invalid API key (public host only).',
      ...errorRef,
    },
    '429': {
      description:
        'Rate limit exceeded. Inspect `Retry-After` and `X-RateLimit-*` ' +
        'response headers.',
      ...errorRef,
    },
    '500': { description: 'Server or configuration error.', ...errorRef },
    '502': { description: 'Upstream service returned an error.', ...errorRef },
    '504': { description: 'Upstream service timed out.', ...errorRef },
  };
}

/** Shared query parameter definitions, referenced by `$ref` from the paths. */
const sharedParameters = {
  Query: {
    name: 'query',
    in: 'query',
    description:
      'Free-text search term. Matched case-insensitively as a partial match (substring) against names and metadata, not an exact match. Accents are significant, and any run of punctuation or symbols acts as a wildcard matching any characters. A term with no letter or digit is rejected with 400.',
    required: false,
    schema: { type: 'string', maxLength: 200 },
  },
  Fuzzy: {
    name: 'fuzzy',
    in: 'query',
    description:
      'Deprecated and ignored. There is no fuzzy matching: `query` is always a case-insensitive partial match. Still accepted ("true" or "false") so existing clients keep working.',
    deprecated: true,
    required: false,
    schema: { type: 'string', enum: ['true', 'false'] },
  },
  Limit: {
    name: 'limit',
    in: 'query',
    description: 'Maximum number of records to return (1–1000).',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 1000 },
  },
  Slug: {
    name: 'slug',
    in: 'query',
    description: 'Return the single record with this exact slug.',
    required: false,
    schema: { type: 'string' },
  },
  ClientId: {
    name: 'X-Client-Id',
    in: 'header',
    description:
      'Opaque per-install identity (8-64 chars, `[A-Za-z0-9_-]`). Optional; ' +
      'when present, requests are additionally rate-limited per client (and ' +
      "per source IP) rather than only against the shared key's global " +
      'limit. Malformed values are treated as absent.',
    required: false,
    schema: { type: 'string', minLength: 8, maxLength: 64 },
  },
} satisfies Record<string, ParameterObject>;

function ref(name: string): ReferenceObject {
  return { $ref: `#/components/parameters/${name}` };
}

/** Build the complete OpenAPI 3.1 document for the public Dorkroom API. */
export function buildOpenApiDocument(): OpenApiDocument {
  return {
    openapi: '3.1.0',
    jsonSchemaDialect: 'https://json-schema.org/draft/2020-12/schema',
    info: {
      title: 'Dorkroom Developer API',
      version: OPENAPI_API_VERSION,
      description:
        'Read-only access to the Dorkroom analog photography database: film ' +
        'stocks, developers, and development recipe combinations, plus a proxy ' +
        'to filmdev.org recipes.\n\n' +
        'Requests to `https://api.dorkroom.art` require an API key in the ' +
        '`X-API-Key` header. Email aaron+dorkroom@affords.art to request access.',
      license: { name: 'AGPL-3.0-only' },
      contact: {
        name: 'Dorkroom',
        url: 'https://dorkroom.art',
        email: 'aaron+dorkroom@affords.art',
      },
    },
    servers: [
      {
        url: 'https://api.dorkroom.art',
        description: 'Public API (API key required)',
      },
      {
        url: '/api',
        description: 'Same-origin (dorkroom.art, anonymous rate-limited)',
      },
    ],
    security: [{ ApiKeyAuth: [] }],
    tags: [
      { name: 'films', description: 'Film stock database.' },
      { name: 'developers', description: 'Developer / chemistry database.' },
      {
        name: 'combinations',
        description: 'Film + developer development recipes.',
      },
      { name: 'stats', description: 'Database record counts.' },
      { name: 'filmdev', description: 'Proxy to filmdev.org recipes.' },
    ],
    paths: {
      '/films': {
        get: {
          tags: ['films'],
          operationId: 'getFilms',
          summary: 'Search and filter film stocks',
          parameters: [
            ref('Query'),
            ref('Fuzzy'),
            ref('Limit'),
            ref('Slug'),
            {
              name: 'colorType',
              in: 'query',
              description:
                'Filter by color type (e.g. "bw", "color", "slide").',
              required: false,
              schema: { type: 'string' },
            },
            {
              name: 'brand',
              in: 'query',
              description: 'Filter by manufacturer brand.',
              required: false,
              schema: { type: 'string' },
            },
            ref('ClientId'),
          ],
          responses: withErrorResponses({
            description: 'Matching film stocks.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/FilmsResponse' },
              },
            },
          }),
        },
      },
      '/developers': {
        get: {
          tags: ['developers'],
          operationId: 'getDevelopers',
          summary: 'Search and filter developers',
          parameters: [
            ref('Query'),
            ref('Fuzzy'),
            ref('Limit'),
            ref('Slug'),
            {
              name: 'type',
              in: 'query',
              description:
                'Filter by developer type (e.g. "concentrate", "powder").',
              required: false,
              schema: { type: 'string' },
            },
            {
              name: 'manufacturer',
              in: 'query',
              description: 'Filter by manufacturer.',
              required: false,
              schema: { type: 'string' },
            },
            ref('ClientId'),
          ],
          responses: withErrorResponses({
            description: 'Matching developers.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/DevelopersResponse' },
              },
            },
          }),
        },
      },
      '/combinations': {
        get: {
          tags: ['combinations'],
          operationId: 'getCombinations',
          summary: 'Search development recipe combinations',
          parameters: [
            {
              name: 'film',
              in: 'query',
              description: 'Filter by film stock slug.',
              required: false,
              schema: { type: 'string' },
            },
            {
              name: 'developer',
              in: 'query',
              description: 'Filter by developer slug.',
              required: false,
              schema: { type: 'string' },
            },
            {
              name: 'id',
              in: 'query',
              description: 'Return the single combination with this id.',
              required: false,
              schema: { type: 'string' },
            },
            {
              name: 'count',
              in: 'query',
              description: 'Page size for pagination (1–1000).',
              required: false,
              schema: { type: 'integer', minimum: 1, maximum: 1000 },
            },
            {
              name: 'page',
              in: 'query',
              description: 'Page number for pagination (1-based).',
              required: false,
              schema: { type: 'integer', minimum: 1 },
            },
            ref('Query'),
            ref('Fuzzy'),
            ref('Limit'),
            ref('ClientId'),
          ],
          responses: withErrorResponses({
            description: 'Matching development recipe combinations.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CombinationsResponse' },
              },
            },
          }),
        },
      },
      '/stats': {
        get: {
          tags: ['stats'],
          operationId: 'getStats',
          summary: 'Database record counts',
          parameters: [ref('ClientId')],
          responses: withErrorResponses({
            description: 'Total record counts per collection.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Stats' },
              },
            },
          }),
        },
      },
      '/filmdev': {
        get: {
          tags: ['filmdev'],
          operationId: 'getFilmdevRecipe',
          summary: 'Look up a filmdev.org recipe',
          description:
            'Proxies the filmdev.org recipe detail endpoint. The response shape ' +
            'is passed through from filmdev.org and is not validated by Dorkroom.',
          parameters: [
            {
              name: 'id',
              in: 'query',
              description: 'filmdev.org recipe id (positive integer).',
              required: true,
              schema: {
                type: 'integer',
                minimum: 1,
                exclusiveMaximum: 10000000,
              },
            },
            ref('ClientId'),
          ],
          responses: withErrorResponses({
            description: 'The filmdev.org recipe payload (passed through).',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  description: 'Opaque filmdev.org recipe object.',
                  additionalProperties: true,
                },
              },
            },
          }),
        },
      },
    },
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description:
            'API key required on `https://api.dorkroom.art`. Same-origin ' +
            'requests via `dorkroom.art/api` are anonymously rate-limited and ' +
            'do not need a key.',
        },
      },
      parameters: sharedParameters,
      schemas: {
        RawFilm: toComponentSchema(rawFilmSchema),
        RawDeveloper: toComponentSchema(rawDeveloperSchema),
        RawCombination: toComponentSchema(rawCombinationSchema),
        Stats: toComponentSchema(statsSchema),
        FilmsResponse: listEnvelope('RawFilm', 'A page of film stocks.'),
        DevelopersResponse: listEnvelope(
          'RawDeveloper',
          'A page of developers.'
        ),
        CombinationsResponse: listEnvelope(
          'RawCombination',
          'A page of development recipe combinations.'
        ),
        ErrorResponse: errorResponseSchema,
      },
    },
  };
}
