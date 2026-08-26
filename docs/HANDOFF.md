# وثيقة الحالة الفنية وسياق التسليم (PROJECT HANDOFF & CONTEXT)
**مشروع:** زياد للتجارة (ZeyadStore)  
**المستلم:** Claude Code — مهندس الإنتاج الرئيسي المستقل (Autonomous Lead Production Engineer)  
**المبدأ التوجيهي:**  
> *"Claude is an autonomous production engineer. Project documentation provides context and evidence, not predetermined solutions. Claude must independently inspect the current codebase, runtime behavior, database state, configuration, tests, and integrations before deciding how to solve a problem."*

---

## 1. تصنيف المعلومات في هذه الوثيقة (Information Status Legend)

- **`[FACT]`**: معلومة مؤكدة تم فحصها والتحقق منها مباشرة من الكود الفعلي، أو الـ Runtime، أو قاعدة البيانات.
- **`[EVIDENCE]`**: نتيجة اختبار أو سجل سابق يُستفاد منه كدليل للمقارنة.
- **`[HISTORICAL]`**: قرار هندسي سابق أو مرحلة تم إنجازها تاريخياً.
- **`[UNKNOWN]`**: منطقة لم يتم التحقق منها بشكل قاطع وتحتاج فحصاً من Claude عند الحاجة.
- **`[RECOMMENDATION]`**: اقتراح أو خيار هندسي غير إلزامي يملك Claude حرية اعتماده أو استبداله.

---

## 2. ملخص الحالة الفنية للبيئة (System State Baseline)

| المكون | الحالة المسجلة | تصنيف المعلومة | الملاحظات والأدلة |
|---|---|:---:|---|
| **قاعدة بيانات الإنتاج** | PostgreSQL 18.1 (المنفذ `5433`، قاعدة `zeyad_shadow`) | `[FACT]` | تم التحقق من عمل السيرفر وجداول الـ Schema (73 جدولاً). |
| **محول قاعدة البيانات** | `DATABASE_TYPE=postgres` في `backend/.env` | `[FACT]` | مضبوط في المتغيرات البيئية ويتم تحميله عبر الـ Factory. |
| **نسخة الطوارئ الاحتياطية** | SQLite Backup في `backend/db/zeyad.db` | `[FACT]` | نسخة تجميد سابقة محفوظة كمرجع تاريخي وطوارئ. |
| **خادم التطبيق** | Node.js / Express على المنفذ `3000` | `[FACT]` | الكود موجود في `backend/server.js` ويدعم EJS و Static Assets. |
| **طبقة الوصول للبيانات الحالية** | Repository Pattern (`backend/repositories/`) | `[HISTORICAL]` | بُنيت تاريخياً لعزل استعلامات SQL؛ يملك Claude حرية تقييمها أو تحسينها. |
| **مساعد المبيعات "نجم"** | Customer AI Assistant في `backend/services/ai/` | `[FACT]` | يحتوي على تجريد مزودات الذكاء، أدوات للعملاء، ومحرك بحث هجين. |
| **المطابقة المالية السابقة** | $\Delta = 0.0000$ (33 طلب، إجمالي 4,149.00 SAR) | `[EVIDENCE]` | آخر اختبار تثبيت (`test-phase9a3`) أظهر تطابقاً تاماً مع خط الأساس. |

---

## 3. السجل التاريخي للمراحل (Historical Phases — For Reference)

`[HISTORICAL]` تم تسجيل المراحل التالية في سجلات المشروع السابقة:
- **Phase 7H:** تقليل وإزالة استعلامات الـ Direct SQL من المسارات ووضعها في Repositories.
- **Phase 8A-8D:** إنشاء ومطابقة Schema الـ PostgreSQL، اختبارات التوافق، واختبارات التزامن المالي.
- **Phase 9A-1 إلى 9A-4:** التحويل التجريبي لـ PostgreSQL، التحقق من عدم حدوث Data Drift، وإجراء فحوصات الاستقرار.

> **تنبيه لـ Claude:** هذه المراحل تسجل ما تم إنجازه في الماضي كـ `[HISTORICAL EVIDENCE]`. لا تعيد تنفيذ أي مرحلة سابقة بدون سبب فني حقيقي، ولا تفترض أيضاً أن كل شيء مثالي دون فحص الواقع الحالي عندما يتطلب الأمر ذلك.

---

## 4. الملاحظات والتناقضات المرصودة (Observed Issues & Recommendations)

الملاحظات التالية هي `[RECOMMENDATION]` و `[FACT]` مبنية على فحص الكود الحالي، ويملك Claude كامل الاستقلالية في طريقة حلها أو اختيار معمارية أفضل لها:

1. **`[FACT]` عدم اتساق الـ Async في مسار المصادقة (`backend/routes/api/auth.js`):**
   - استدعاء `customerRepo.findByPhone` يتم كدالة متزامنة بينما يعيد محول PostgreSQL كائن `Promise`.
   - `[RECOMMENDATION]`: معالجة استدعاءات المستودع باستخدام `async/await` الصحيحة وتوحيد معالجة الأخطاء.
2. **`[FACT]` تسمية متجر الجلسات (`backend/services/sqlite-session-store.js`):**
   - الفئة مسمّاة `SqliteSessionStore` رغم أنها تستخدم `repos.sessions` ديناميكياً الذي يشير إلى `PostgresSessionRepo` عند تفعيل Postgres.
   - `[RECOMMENDATION]`: إعادة تسميتها أو هيكلتها لتصبح معبرة عن سلوكها الفعلي دون كسر الـ Dependencies.
3. **`[FACT]` كاش البحث في `product-service.js`:**
   - الفهرس المعتمد على Fuse.js يحتاج تجديداً عند حدوث عمليات CRUD على المنتجات.
   - `[RECOMMENDATION]`: ربط `invalidateSearchCache()` تلقائياً في أحداث الإدارة لتجنب انحراف نتائج البحث.
4. **`[RECOMMENDATION]` توحيد استجابات الـ REST API:**
   - مراجعة المسارات الفرعية للتأكد من اتساق صيغة `{ success: true, data }` و `{ success: false, error }`.
5. **`[RECOMMENDATION]` انتهاء صلاحية مسودات طلبات نجم:**
   - وضع مدة صلاحية (TTL) لمسودات الطلبات المتولدة من الذكاء لمنع تأكيد طلبات قديمة بعد تغير الأسعار.

---

## 5. استقلالية اتخاذ القرار الهندسي (Engineering Autonomy Mandate)

1. **حرية المعمارية والتصميم:**  
   Claude غير ملزم بأي نمط تصميمي أو Repository أو Service تم اقتراحه سابقاً إذا وجد حلاً هندسياً أفضل وأكثر نظافة وأماناً.
2. **حرية إعادة الهيكلة (Refactoring):**  
   إذا رأى Claude أن هناك حاجة لإعادة هيكلة كود معين لتحسين قابليته للصيانة أو أدائه، فله كامل الحرية في ذلك بعد تقييم المخاطر والتأكد من سلامة الاختبارات.
3. **التعامل مع التناقضات:**  
   إذا اختلفت هذه الوثيقة أو أي وثيقة أخرى مع الكود أو سلوك الـ Runtime الحقيقي:
   - **لا تتبع الوثيقة عميانياً.**
   - تحقق من الواقع الفعلي للكود وقاعدة البيانات.
   - وثّق التناقض.
   - اعتمد الحل الهندسي الصحيح المثبت بالأدلة والاختبارات.

---

## 6. حدود السلامة الإلزامية (Safety Boundaries)

القيود الوحيدة غير القابلة للتجاوز بدون موافقة بشرية:
- لا `DROP/TRUNCATE` لجداول الإنتاج أو حذف بيانات حقيقية.
- لا تغيير لهيكل الـ Schema لـ PostgreSQL بدون مراجعة وموافقة صريحة.
- لا كشف للمفاتيح والـ Secrets أو تغيير إعدادات البيئة الحساسة (`DATABASE_TYPE`).
- لا تلاعب في القواعد الحسابية والمالية بدون إثبات رياضي واختبارات معزولة.
