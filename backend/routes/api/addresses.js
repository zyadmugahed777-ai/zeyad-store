const router = require('express').Router();
const { addressService } = require('../../services/address-service');

// Get all saved addresses for current user / guest
router.get('/', (req, res) => {
  try {
    const customerId = req.session?.customer?.id || null;
    const guestId = req.headers['x-guest-id'] || req.query.guestId || null;

    const addresses = addressService.getAddresses({ customerId, guestId });
    res.json({
      success: true,
      count: addresses.length,
      data: addresses
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get single address
router.get('/:id', (req, res) => {
  try {
    const customerId = req.session?.customer?.id || null;
    const guestId = req.headers['x-guest-id'] || req.query.guestId || null;

    const address = addressService.getAddressById(req.params.id, { customerId, guestId });
    if (!address) {
      return res.status(404).json({ success: false, error: 'العنوان غير موجود أو لا تملك صلاحية الوصول إليه' });
    }
    res.json({ success: true, data: address });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create new address
router.post('/', (req, res) => {
  try {
    const customerId = req.session?.customer?.id || null;
    const guestId = req.headers['x-guest-id'] || req.body.guestId || null;

    const address = addressService.createAddress(req.body, { customerId, guestId });
    res.status(201).json({
      success: true,
      message: 'تم حفظ العنوان بنجاح',
      data: address
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Update address
router.put('/:id', (req, res) => {
  try {
    const customerId = req.session?.customer?.id || null;
    const guestId = req.headers['x-guest-id'] || req.body.guestId || null;

    const address = addressService.updateAddress(req.params.id, req.body, { customerId, guestId });
    res.json({
      success: true,
      message: 'تم تحديث العنوان بنجاح',
      data: address
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Delete address
router.delete('/:id', (req, res) => {
  try {
    const customerId = req.session?.customer?.id || null;
    const guestId = req.headers['x-guest-id'] || req.query.guestId || null;

    addressService.deleteAddress(req.params.id, { customerId, guestId });
    res.json({
      success: true,
      message: 'تم حذف العنوان بنجاح'
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Set address as default
router.post('/:id/default', (req, res) => {
  try {
    const customerId = req.session?.customer?.id || null;
    const guestId = req.headers['x-guest-id'] || req.body.guestId || null;

    const address = addressService.setDefault(req.params.id, { customerId, guestId });
    res.json({
      success: true,
      message: 'تم تعيين العنوان كعنوان افتراضي',
      data: address
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
