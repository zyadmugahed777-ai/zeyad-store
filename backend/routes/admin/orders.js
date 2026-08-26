const router = require('express').Router();
const { getRepositories } = require('../../repositories');
const { parsePagination } = require('../../utils/helpers');
const { setFlash } = require('../../middleware/auth');

router.get('/', async (req, res, next) => {
  try {
    const orderRepo = getRepositories().orders;
    const { page, limit, offset } = parsePagination(req.query);
    const search = req.query.q || '';
    const status = req.query.status || '';

    const filters = { search, status };
    const totalItems = await orderRepo.count(filters);
    const orders = await orderRepo.findAll(filters, limit, offset);

    res.render('admin/orders/list', {
      title: 'الطلبات',
      active: 'orders',
      orders,
      search,
      status,
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit)
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const orderRepo = getRepositories().orders;
    const order = await orderRepo.findById(req.params.id);
    if (!order) {
      return res.status(404).render('admin/error', {
        title: 'الطلب غير موجود',
        active: 'orders',
        message: 'الطلب غير موجود أو تم حذفه'
      });
    }

    const items = await orderRepo.findItemsByOrderId(order.id);
    const payment = await orderRepo.findPaymentByOrderId(order.id);

    res.render('admin/orders/detail', {
      title: 'تفاصيل الطلب ' + order.order_id,
      active: 'orders',
      order,
      items,
      payment
    });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/status', async (req, res, next) => {
  try {
    const orderRepo = getRepositories().orders;
    await orderRepo.updateStatus(req.params.id, req.body.status);
    setFlash(req, 'success', 'تم تحديث حالة الطلب بنجاح');
    res.redirect('/admin/orders/' + req.params.id);
  } catch (error) {
    next(error);
  }
});

module.exports = router;