const router = require('express').Router();
const { getRepositories } = require('../../repositories');
const { normalizePhone } = require('../../utils/helpers');

/**
 * Login or Quick Register Customer (No password / OTP required)
 */
router.post('/login', async (req, res, next) => {
  try {
    const { customers: customerRepo } = getRepositories();
    const { name, phone, email, city, address } = req.body;
    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      return res.status(400).json({ success: false, error: 'يرجى إدخال رقم الهاتف' });
    }

    // Split name if provided
    const nameParts = String(name || '').trim().split(/\s+/);
    const firstName = nameParts[0] || 'عميل';
    const lastName = nameParts.slice(1).join(' ') || '';

    // Check if customer exists
    let customer = await customerRepo.findByPhone(cleanPhone);

    if (!customer) {
      // Create new customer
      const newId = await customerRepo.create({
        first_name: firstName,
        last_name: lastName,
        phone: cleanPhone,
        email: email || '',
        city: city || '',
        address_detail: address || ''
      });

      customer = await customerRepo.findById(newId);
    } else if (name || email || city || address) {
      // Update customer info if provided
      await customerRepo.update(customer.id, {
        first_name: firstName || customer.first_name,
        last_name: lastName || customer.last_name,
        email: email !== undefined ? email : customer.email,
        city: city !== undefined ? city : customer.city,
        address_detail: address !== undefined ? address : customer.address_detail
      });

      customer = await customerRepo.findById(customer.id);
    }

    req.session.customer = {
      id: customer.id,
      name: `${customer.first_name || ''} ${customer.last_name || ''}`.trim(),
      firstName: customer.first_name,
      lastName: customer.last_name,
      phone: customer.phone,
      email: customer.email,
      city: customer.city,
      district: customer.district,
      addressDetail: customer.address_detail
    };

    res.json({
      success: true,
      data: req.session.customer
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Register Customer
 */
router.post('/register', (req, res, next) => {
  req.url = '/login';
  router.handle(req, res, next);
});

/**
 * Get current logged in customer
 */
router.get('/me', async (req, res, next) => {
  try {
    const { customers: customerRepo } = getRepositories();
    const phone = req.query.phone || req.session.customer?.phone;

    if (!phone) {
      return res.json({ success: true, data: null });
    }

    const customer = await customerRepo.findByPhone(normalizePhone(phone));
    if (!customer) {
      return res.json({ success: true, data: null });
    }

    const profile = {
      id: customer.id,
      name: `${customer.first_name || ''} ${customer.last_name || ''}`.trim(),
      firstName: customer.first_name,
      lastName: customer.last_name,
      phone: customer.phone,
      email: customer.email,
      city: customer.city,
      district: customer.district,
      addressDetail: customer.address_detail,
      totalOrders: customer.total_orders || 0,
      totalSpent: customer.total_spent || 0
    };

    res.json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
});

/**
 * Update Customer Profile
 */
router.post('/profile', async (req, res, next) => {
  try {
    const { customers: customerRepo } = getRepositories();
    const { phone, firstName, lastName, email, city, district, addressDetail } = req.body;
    const cleanPhone = normalizePhone(phone || req.session.customer?.phone);

    if (!cleanPhone) {
      return res.status(400).json({ success: false, error: 'تعذر العثور على حساب المستخدم' });
    }

    await customerRepo.updateByPhone(cleanPhone, {
      first_name: firstName || '',
      last_name: lastName || '',
      email: email || '',
      city: city || '',
      district: district || '',
      address_detail: addressDetail || ''
    });

    const updated = await customerRepo.findByPhone(cleanPhone);
    const profile = {
      id: updated.id,
      name: `${updated.first_name || ''} ${updated.last_name || ''}`.trim(),
      firstName: updated.first_name,
      lastName: updated.last_name,
      phone: updated.phone,
      email: updated.email,
      city: updated.city,
      district: updated.district,
      addressDetail: updated.address_detail
    };

    req.session.customer = profile;
    res.json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
});

/**
 * Logout
 */
router.post('/logout', (req, res) => {
  if (req.session) {
    delete req.session.customer;
  }
  res.json({ success: true });
});

module.exports = router;
