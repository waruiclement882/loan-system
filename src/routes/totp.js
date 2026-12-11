const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middlewares/authMiddleware');
const totpController = require('../controllers/totpController');

// Public: proved by the signed login challenge, not by a token
router.post('/verify', totpController.verifyLogin);

router.use(verifyToken);
router.get('/status', totpController.status);
router.post('/setup', totpController.setup);
router.post('/confirm', totpController.confirm);

module.exports = router;
