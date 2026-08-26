const { getRepositories } = require('../../repositories');
const { createProvider } = require('./providers');
const { getSystemInstructions, getKnowledge, getMemory, getProviderSettings } = require('./settings-store');
const { runTool, createOperationalTasks } = require('./tools');
const { logAiActivity } = require('./activity');

async function listConversations(userId, search = '') {
  return await getRepositories().ai.listConversations(userId, search, 60);
}

async function createConversation(userId, title = 'محادثة جديدة') {
  return await getRepositories().ai.createConversation(title, userId);
}

async function getConversation(id) {
  const repos = getRepositories();
  const conversation = await repos.ai.getConversationById(id);
  if (!conversation) return null;
  conversation.messages = (await repos.ai.getConversationMessages(id)) || [];
  return conversation;
}

async function renameConversation(id, title, userId) {
  await getRepositories().ai.renameConversation(id, title, userId);
  return await getConversation(id);
}

async function deleteConversation(id, userId) {
  await getRepositories().ai.deleteConversation(id, userId);
}

async function clearConversation(id, userId) {
  const repos = getRepositories();
  const row = await repos.ai.getConversationById(id);
  if (row && (!userId || row.created_by === userId)) {
    await repos.ai.clearConversationMessages(id);
  }
}

async function addMessage(conversationId, role, content, metadata = null) {
  return await getRepositories().ai.addMessage(conversationId, role, content, metadata);
}

function selectTools(message) {
  const text = String(message || '').toLowerCase();
  const tools = [];
  if (/مبيعات|sales|revenue|ايراد|إيراد/.test(text)) tools.push(['get_sales_summary', { period: text.includes('اليوم') ? 'today' : '30d' }]);
  if (/أكثر|افضل|أفضل|top|best/.test(text) && /منتج|products/.test(text)) tools.push(['get_top_products', { period: '30d' }]);
  if (/بدون صور|لا تحتوي على صور|missing images|without images/.test(text)) tools.push(['get_products_without_images', {}]);
  if (/بدون سعر|بدون أسعار|missing prices|without prices/.test(text)) tools.push(['get_products_without_prices', {}]);
  if (/طلبات|orders/.test(text)) tools.push(['get_orders', { status: text.includes('الجديدة') ? 'pending' : '', period: '30d' }]);
  if (/مخزون|inventory|stock/.test(text)) tools.push(['get_inventory_summary', {}]);
  if (/seo|محركات البحث|سيو/.test(text)) tools.push(['get_seo_status', {}]);
  if (/أخطاء|اخطاء|errors|health|صحة|افحص/.test(text)) tools.push(['get_system_status', {}], ['get_error_logs', {}]);
  if (/أداء|performance|سرعة/.test(text)) tools.push(['get_page_performance', {}]);
  if (/بحث|search/.test(text)) tools.push(['get_search_statistics', {}]);
  if (/تقرير|brief|ملخص|انتباهي|اليوم|overview|dashboard/.test(text)) tools.push(['get_store_overview', {}]);
  if (tools.length === 0) tools.push(['get_store_overview', {}]);
  return tools;
}

function buildContextBlock(toolResults) {
  return toolResults.map((item) => `Tool: ${item.tool}\nResult JSON: ${JSON.stringify(item.result, null, 2)}`).join('\n\n');
}

function localArabicAnswer(message, toolResults) {
  const overview = toolResults.find((item) => item.tool === 'get_store_overview')?.result;
  const sales = toolResults.find((item) => item.tool === 'get_sales_summary')?.result;
  const top = toolResults.find((item) => item.tool === 'get_top_products')?.result;
  const missingImages = toolResults.find((item) => item.tool === 'get_products_without_images')?.result;
  const missingPrices = toolResults.find((item) => item.tool === 'get_products_without_prices')?.result;

  const lines = ['اعتمدت على بيانات المتجر المتاحة من الأدوات المعتمدة.'];
  if (overview) {
    lines.push('');
    lines.push('| المؤشر | القيمة |');
    lines.push('|---|---:|');
    lines.push(`| مبيعات اليوم | ${Number(overview.todayRevenue).toLocaleString('ar-YE')} ر.ي |`);
    lines.push(`| طلبات اليوم | ${overview.todayOrders} |`);
    lines.push(`| الطلبات المعلقة | ${overview.pendingOrders} |`);
    lines.push(`| المنتجات بدون صور | ${overview.productsWithoutImages} |`);
    lines.push(`| المنتجات بدون أسعار | ${overview.productsWithoutPrices} |`);
    lines.push(`| رسائل غير مقروءة | ${overview.unreadMessages} |`);
  }
  if (sales) {
    lines.push('');
    lines.push(`ملخص المبيعات: ${Number(sales.revenue || 0).toLocaleString('ar-YE')} ر.ي من ${sales.orders_count || 0} طلب خلال الفترة المحددة.`);
  }
  if (top && top.length) {
    lines.push('');
    lines.push('أكثر المنتجات مبيعًا:');
    top.slice(0, 5).forEach((product, index) => {
      lines.push(`${index + 1}. ${product.product_title}: ${product.quantity_sold} قطعة، ${Number(product.revenue || 0).toLocaleString('ar-YE')} ر.ي`);
    });
  }
  if (missingImages && missingImages.length) {
    lines.push('');
    lines.push(`يوجد ${missingImages.length} منتجًا ظاهرًا في العينة بدون صور. أولوية المعالجة: المنتجات النشطة والأعلى سعرًا.`);
  }
  if (missingPrices && missingPrices.length) {
    lines.push('');
    lines.push(`يوجد ${missingPrices.length} منتجًا ظاهرًا في العينة بدون أسعار. لا أنصح بعرضها للعملاء قبل تحديث السعر.`);
  }
  lines.push('');
  lines.push('التوصية التشغيلية: ابدأ بالطلبات المعلقة، ثم المنتجات بدون أسعار، ثم المنتجات بدون صور لأنها تؤثر مباشرة على الثقة والتحويل.');
  return lines.join('\n');
}

async function generateChatResponse({ conversationId, message, userId }) {
  let conversation = conversationId ? await getConversation(conversationId) : null;
  if (!conversation) conversation = await createConversation(userId, String(message || '').slice(0, 50) || 'محادثة جديدة');

  await addMessage(conversation.id, 'user', message);
  const selectedTools = selectTools(message);
  const toolResults = [];
  for (const [toolName, args] of selectedTools) {
    const res = await runTool(toolName, args, { conversationId: conversation.id, userId });
    toolResults.push({ tool: toolName, result: res });
  }

  const providerSettings = await getProviderSettings(true);
  const sysInst = await getSystemInstructions();
  const knw = await getKnowledge();
  const mem = await getMemory();
  const system = [
    sysInst.body,
    'Store knowledge:',
    JSON.stringify(knw, null, 2),
    'Administrator memory and business rules:',
    JSON.stringify(mem, null, 2),
    'Approved tool outputs for this turn:',
    buildContextBlock(toolResults)
  ].join('\n\n');

  let content;
  let providerUsed = false;
  try {
    if (providerSettings.provider !== 'bedrock' || process.env.AWS_REGION || process.env.AWS_ACCESS_KEY_ID || process.env.AWS_PROFILE) {
      content = await createProvider(providerSettings).complete({
        system,
        messages: [{ role: 'user', content: message }]
      });
      providerUsed = Boolean(content);
    }
  } catch (error) {
    content = `${localArabicAnswer(message, toolResults)}\n\nتنبيه: تعذر الاتصال بمزود الذكاء الاصطناعي: ${error.message}`;
  }

  if (!content) content = localArabicAnswer(message, toolResults);

  const metadata = { tools: toolResults.map((item) => item.tool), providerUsed };
  await addMessage(conversation.id, 'assistant', content, metadata);
  try {
    await logAiActivity({
      userId,
      action: 'Generated assistant response',
      toolName: toolResults.map((item) => item.tool).join(','),
      affectedType: 'conversation',
      affectedId: conversation.id,
      result: 'success'
    });
  } catch (_) {}

  if (/تقرير|brief|ملخص|انتباهي|اليوم/.test(String(message || '').toLowerCase())) {
    await createOperationalTasks();
  }

  return { conversationId: conversation.id, content, metadata };
}

async function getDailyBriefing() {
  const overview = await runTool('get_store_overview', {});
  const topProducts = (await runTool('get_top_products', { period: '30d', limit: 3 })) || [];
  const tasks = (await createOperationalTasks()) || [];
  return {
    title: 'GOOD MORNING',
    overview,
    priorities: tasks.filter((task) => task.status === 'open').slice(0, 5),
    recommendation: topProducts.length
      ? `أعلى منتج مبيعًا خلال آخر 30 يومًا هو ${topProducts[0].product_title}.`
      : 'لا توجد مبيعات كافية لاستخراج توصية منتج بعد.'
  };
}

module.exports = {
  listConversations,
  createConversation,
  getConversation,
  renameConversation,
  deleteConversation,
  clearConversation,
  addMessage,
  generateChatResponse,
  getDailyBriefing
};
