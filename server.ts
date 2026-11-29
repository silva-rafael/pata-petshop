import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { DEFAULT_PRODUCTS, DEFAULT_STORE_SETTINGS } from './src/lib/seedData.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Ensure uploads directory exists safely inside workspace
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// In-memory idempotency cache for duplicate order protection (TTL: 15 minutes)
const recentOrderKeys = new Map<string, { orderNumber: string; createdAt: number }>();
const ORDER_KEY_TTL_MS = 15 * 60 * 1000;

function cleanupExpiredOrderKeys() {
  const now = Date.now();
  for (const [key, entry] of recentOrderKeys.entries()) {
    if (now - entry.createdAt > ORDER_KEY_TTL_MS) {
      recentOrderKeys.delete(key);
    }
  }
}

app.use(express.json({ limit: '4mb' }));
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

// Verify Firebase ID Token via Identity Toolkit REST API (works without IAM on Starter Tier)
async function verifyFirebaseToken(authHeader: string | undefined): Promise<{ email: string; uid: string; emailVerified: boolean } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user || !user.localId || !user.email) return null;
    return {
      uid: user.localId,
      email: user.email.toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

// Helper to decode Firestore REST value into JS primitive
function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreValue)
      : [];
  }
  if ('mapValue' in val) {
    const obj: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      obj[k] = decodeFirestoreValue(v);
    }
    return obj;
  }
  return undefined;
}

async function fetchFirestoreDocument(docPath: string): Promise<Record<string, any> | null> {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
  const url = `${baseUrl}/${docPath}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const resp = await fetch(url);
  if (!resp.ok) return null;
  const json = (await resp.json()) as { fields?: Record<string, any> };
  if (!json.fields) return null;
  const result: Record<string, any> = {};
  for (const [k, v] of Object.entries(json.fields)) {
    result[k] = decodeFirestoreValue(v);
  }
  return result;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// CEP lookup proxy (strictly constrained to 8 digits and viacep.com.br)
app.get('/api/cep/:cep', async (req, res) => {
  const cleanCep = String(req.params.cep || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(cleanCep)) {
    return res.status(400).json({ error: 'CEP inválido. Informe 8 dígitos numéricos.' });
  }
  try {
    const resp = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
    if (!resp.ok) {
      return res.status(502).json({ error: 'Serviço de CEP indisponível no momento.' });
    }
    const data = (await resp.json()) as {
      erro?: boolean;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };
    if (data.erro) {
      return res.status(404).json({ error: 'CEP não encontrado.' });
    }
    return res.json({
      cep: cleanCep,
      street: data.logradouro || '',
      neighborhood: data.bairro || '',
      city: data.localidade || '',
      state: data.uf || '',
    });
  } catch {
    return res.status(502).json({ error: 'Não foi possível consultar o CEP.' });
  }
});

// Secure image upload endpoint for authenticated staff
app.post('/api/uploads', async (req, res) => {
  const user = await verifyFirebaseToken(req.headers.authorization);
  if (!user || !user.emailVerified) {
    return res.status(401).json({ error: 'Autenticação necessária para enviar imagens.' });
  }

  const { mimeType, dataBase64, filename } = req.body || {};
  const allowedMimes: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };

  const ext = allowedMimes[String(mimeType || '').toLowerCase()];
  if (!ext) {
    return res.status(400).json({ error: 'Formato inválido. Utilize JPG, PNG ou WEBP.' });
  }

  if (typeof dataBase64 !== 'string' || dataBase64.length < 16 || dataBase64.length > 3_200_000) {
    return res.status(400).json({ error: 'Imagem inválida ou acima do limite permitido (2MB).' });
  }

  const cleanBase64 = dataBase64.replace(/^data:image\/[a-z+]+;base64,/i, '');
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    return res.status(400).json({ error: 'Arquivo excede o limite de 2MB.' });
  }

  const safeSlug = String(filename || 'petshop')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32) || 'petshop';
  const storedName = `${safeSlug}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
  const resolvedPath = path.resolve(UPLOADS_DIR, storedName);

  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'Caminho de arquivo inválido.' });
  }

  await fs.promises.writeFile(resolvedPath, buffer);
  return res.json({ url: `/uploads/${storedName}` });
});

// Authoritative server-side order calculation, stock check, and duplicate-order guard
app.post('/api/orders/prepare', async (req, res) => {
  cleanupExpiredOrderKeys();

  const body = req.body || {};
  const idempotencyKey = String(body.idempotencyKey || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)) {
    return res.status(400).json({ error: 'Chave de pedido inválida.' });
  }

  const existingOrder = recentOrderKeys.get(idempotencyKey);
  if (existingOrder) {
    return res.status(409).json({
      error: `Este pedido já foi processado (Nº ${existingOrder.orderNumber}). Evitamos envio duplicado.`,
      orderNumber: existingOrder.orderNumber,
    });
  }

  const itemsInput = Array.isArray(body.items) ? body.items : [];
  if (itemsInput.length === 0 || itemsInput.length > 50) {
    return res.status(400).json({ error: 'O carrinho deve conter entre 1 e 50 itens.' });
  }

  const deliveryMethod = body.deliveryMethod === 'delivery' ? 'delivery' : 'pickup';
  const neighborhoodName = String(body.neighborhood || '').trim();
  const paymentMethod = String(body.paymentMethod || '');
  if (!['pix', 'credit_card', 'debit_card', 'cash'].includes(paymentMethod)) {
    return res.status(400).json({ error: 'Forma de pagamento inválida.' });
  }

  // Fetch authoritative settings & product prices from Firestore REST API (fallback to server seed if unseeded)
  const storeSettings = (await fetchFirestoreDocument('settings/store')) || DEFAULT_STORE_SETTINGS;

  const verifiedItems: Array<{
    productId: string;
    sku: string;
    name: string;
    variantLabel: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }> = [];

  let subtotal = 0;

  for (const rawItem of itemsInput) {
    const productId = String(rawItem?.productId || '').trim();
    const variantId = rawItem?.variantId ? String(rawItem.variantId).trim() : '';
    const quantity = Math.floor(Number(rawItem?.quantity || 0));

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(productId) || quantity <= 0 || quantity > 99) {
      return res.status(400).json({ error: 'Item ou quantidade inválida no carrinho.' });
    }

    let product: Record<string, any> | null = await fetchFirestoreDocument(`products/${productId}`);
    if (!product) {
      product = DEFAULT_PRODUCTS.find((p) => p.id === productId) || null;
    }
    if (!product || product.active === false) {
      return res.status(400).json({ error: 'Um dos produtos selecionados não está mais disponível.' });
    }

    const basePrice =
      typeof product.promoPrice === 'number' && product.promoPrice > 0 && product.promoPrice < product.price
        ? Number(product.promoPrice)
        : Number(product.price);

    let unitPrice = basePrice;
    let availableStock = Number(product.stock ?? 0);
    let variantLabel = 'Padrão';
    let sku = String(product.sku || 'SKU');

    if (variantId && Array.isArray(product.variants)) {
      const foundVariant = product.variants.find((v: any) => v && v.id === variantId);
      if (foundVariant) {
        unitPrice = Math.max(0.01, basePrice + Number(foundVariant.priceDelta || 0));
        availableStock = Number(foundVariant.stock ?? availableStock);
        variantLabel = String(foundVariant.label || 'Padrão');
        if (foundVariant.skuSuffix) {
          sku = `${sku}-${foundVariant.skuSuffix}`;
        }
      }
    }

    if (availableStock < quantity) {
      return res.status(400).json({
        error: `Estoque insuficiente para "${product.name}" (${variantLabel}). Disponível: ${availableStock}.`,
      });
    }

    const roundedUnit = Math.round(unitPrice * 100) / 100;
    const lineTotal = Math.round(roundedUnit * quantity * 100) / 100;
    subtotal = Math.round((subtotal + lineTotal) * 100) / 100;

    verifiedItems.push({
      productId,
      sku,
      name: String(product.name),
      variantLabel,
      quantity,
      unitPrice: roundedUnit,
      lineTotal,
    });
  }

  // Validate minimum order value
  const minOrderValue = Number(storeSettings.minOrderValue ?? 0);
  if (minOrderValue > 0 && subtotal < minOrderValue) {
    return res.status(400).json({
      error: `O valor mínimo do pedido é R$ ${minOrderValue.toFixed(2).replace('.', ',')}.`,
    });
  }

  // Calculate authoritative delivery fee
  let deliveryFee = 0;
  if (deliveryMethod === 'delivery') {
    const freeThreshold = Number(storeSettings.freeShippingThreshold ?? 0);
    const defaultFee = Number(storeSettings.defaultDeliveryFee ?? 12);
    const neighborhoods: Array<{ name: string; fee: number }> = Array.isArray(
      storeSettings.deliveryNeighborhoods
    )
      ? storeSettings.deliveryNeighborhoods
      : [];

    if (freeThreshold > 0 && subtotal >= freeThreshold) {
      deliveryFee = 0;
    } else if (neighborhoodName) {
      const matched = neighborhoods.find(
        (n) => n && String(n.name).toLowerCase() === neighborhoodName.toLowerCase()
      );
      deliveryFee = matched ? Number(matched.fee || 0) : defaultFee;
    } else {
      deliveryFee = defaultFee;
    }
  }

  deliveryFee = Math.round(Math.max(0, deliveryFee) * 100) / 100;
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;

  // Validate cash change amount
  const needsChange = paymentMethod === 'cash' && Boolean(body.needsChange);
  const changeFor = needsChange ? Number(body.changeFor || 0) : 0;
  if (needsChange && changeFor < total) {
    return res.status(400).json({
      error: 'O valor para troco deve ser maior ou igual ao total do pedido.',
    });
  }

  // Generate 6-digit readable order number
  const orderNumber = String(Math.floor(100000 + (Date.now() % 900000)));
  recentOrderKeys.set(idempotencyKey, { orderNumber, createdAt: Date.now() });

  return res.json({
    orderId: `ord_${idempotencyKey}`,
    orderNumber,
    items: verifiedItems,
    subtotal,
    deliveryFee,
    total,
    needsChange,
    changeFor,
  });
});

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pata Nobre server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
