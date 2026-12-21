import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Alert,
  Modal,
  Linking,
  Share,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import * as Print from 'expo-print';

const STORAGE_COUPONS = '@cuponera_pro_coupons_v2';
const STORAGE_CONFIG = '@cuponera_pro_config_v2';

const COLOR_PALETTE = [
  { name: 'Azul Ejecutivo', hex: '#1D4ED8', lightText: true },
  { name: 'Esmeralda', hex: '#047857', lightText: true },
  { name: 'Borgoña', hex: '#991B1B', lightText: true },
  { name: 'Naranja', hex: '#C2410C', lightText: true },
  { name: 'Violeta', hex: '#6D28D9', lightText: true },
  { name: 'Negro Clásico', hex: '#111827', lightText: true },
  { name: 'Amarillo', hex: '#EAB308', lightText: false },
  { name: 'Turquesa', hex: '#06B6D4', lightText: false },
  { name: 'Lila Claro', hex: '#A78BFA', lightText: false },
];

const TICKET_TEMPLATES = [
  { id: 'CLASSIC', label: '1. Clásico' },
  { id: 'GIFT_RIBBON', label: '2. Gala / Regalo' },
  { id: 'LUXURY_DARK', label: '3. Negro & Oro' },
  { id: 'STUB_BARCODE', label: '4. Ticket Troquel' },
  { id: 'MODERN_SPLIT', label: '5. Promo Moderna' },
];

const DEFAULT_CONFIG = {
  businessName: 'MI COMERCIO',
  category: 'Indumentaria y Accesorios',
  phone: '',
  address: '',
  accentColor: '#1D4ED8',
  pin: '1234',
};

const isLightColor = (hex) => {
  const lightHexes = ['#EAB308', '#06B6D4', '#A78BFA'];
  return lightHexes.includes((hex || '').toUpperCase());
};

export default function App() {
  const [activeTab, setActiveTab] = useState('create');
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [coupons, setCoupons] = useState([]);

  // Formulario nuevo cupón
  const [couponType, setCouponType] = useState('PERCENT'); // 'PERCENT' | 'AMOUNT' | 'GIFT' | 'FREE'
  const [templateStyle, setTemplateStyle] = useState('CLASSIC');
  const [valueInput, setValueInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientDni, setClientDni] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [validDays, setValidDays] = useState('30');
  const [maxUsesInput, setMaxUsesInput] = useState('1');
  const [notes, setNotes] = useState('');

  // Listado y filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal de Ticket
  const [selectedCoupon, setSelectedCoupon] = useState(null);
  const ticketRef = useRef(null);

  // Modal de Seguridad PIN
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pendingAction, setPendingAction] = useState(null);

  // Estados de configuración
  const [editBusinessName, setEditBusinessName] = useState(DEFAULT_CONFIG.businessName);
  const [editCategory, setEditCategory] = useState(DEFAULT_CONFIG.category);
  const [editPhone, setEditPhone] = useState(DEFAULT_CONFIG.phone);
  const [editAddress, setEditAddress] = useState(DEFAULT_CONFIG.address);
  const [editColor, setEditColor] = useState(DEFAULT_CONFIG.accentColor);
  const [editPin, setEditPin] = useState(DEFAULT_CONFIG.pin);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      const savedConfig = await AsyncStorage.getItem(STORAGE_CONFIG);
      if (savedConfig) {
        const parsed = JSON.parse(savedConfig);
        setConfig(parsed);
        setEditBusinessName(parsed.businessName);
        setEditCategory(parsed.category);
        setEditPhone(parsed.phone);
        setEditAddress(parsed.address);
        setEditColor(parsed.accentColor);
        setEditPin(parsed.pin);
      }
      const savedCoupons = await AsyncStorage.getItem(STORAGE_COUPONS);
      if (savedCoupons) {
        setCoupons(JSON.parse(savedCoupons));
      }
    } catch (e) {
      console.log('Error cargando datos', e);
    }
  };

  const persistCoupons = async (updated) => {
    setCoupons(updated);
    try {
      await AsyncStorage.setItem(STORAGE_COUPONS, JSON.stringify(updated));
    } catch (e) {
      Alert.alert('Error', 'No se pudo guardar en el almacenamiento local.');
    }
  };

  const generateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let randomPart = '';
    for (let i = 0; i < 6; i++) {
      randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `CP-${randomPart}`;
  };

  const formatDate = (isoString) => {
    const d = new Date(isoString);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const handleCreateCoupon = async () => {
    if (couponType !== 'FREE' && !valueInput.trim()) {
      Alert.alert('Falta el beneficio', 'Ingresá el porcentaje o el monto del cupón.');
      return;
    }

    const daysNum = parseInt(validDays, 10) || 30;
    const usesNum = Math.max(1, parseInt(maxUsesInput, 10) || 1);
    const now = new Date();
    const expires = new Date(now.getTime() + daysNum * 24 * 60 * 60 * 1000);

    const defaultTitle =
      couponType === 'FREE'
        ? 'PASE SIN CARGO / FREE'
        : couponType === 'GIFT'
        ? 'GIFT VOUCHER'
        : couponType === 'PERCENT'
        ? 'CUPÓN DE DESCUENTO'
        : 'VOUCHER PROMOCIONAL';

    const newCoupon = {
      id: Date.now().toString(),
      code: generateCode(),
      type: couponType,
      template: templateStyle,
      value: couponType === 'FREE' ? valueInput.trim() || 'SIN CARGO' : valueInput.trim(),
      title: titleInput.trim() || defaultTitle,
      clientName: clientName.trim() || 'Portador / Cliente',
      clientDni: clientDni.trim(),
      clientPhone: clientPhone.trim(),
      notes: notes.trim(),
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      maxUses: usesNum,
      usedCount: 0,
      status: 'ACTIVE',
      redeemedAt: null,
    };

    const updated = [newCoupon, ...coupons];
    await persistCoupons(updated);

    setValueInput('');
    setTitleInput('');
    setClientName('');
    setClientDni('');
    setClientPhone('');
    setNotes('');
    setMaxUsesInput('1');

    setSelectedCoupon(newCoupon);
  };

  const formatBenefitText = (coupon) => {
    if (coupon.type === 'PERCENT') return `${coupon.value}% OFF`;
    if (coupon.type === 'FREE') {
      return coupon.value && coupon.value !== 'SIN CARGO'
        ? `FREE • ${coupon.value}`
        : 'SIN CARGO';
    }
    return `$${coupon.value}`;
  };

  const buildShareText = (coupon) => {
    const benefit = formatBenefitText(coupon);
    const usesText =
      (coupon.maxUses || 1) > 1
        ? `Válido por ${coupon.maxUses} usos (quedan ${(coupon.maxUses || 1) - (coupon.usedCount || 0)}).`
        : 'Válido por un único uso.';

    const lines = [
      `🎟️ *${coupon.title}*`,
      `🏪 *${config.businessName}* (${config.category})`,
      `━━━━━━━━━━━━━━━━━━`,
      `🎁 *BENEFICIO:* ${benefit}`,
      `🔑 *CÓDIGO:* ${coupon.code}`,
      `👤 *TITULAR:* ${coupon.clientName}${coupon.clientDni ? ` (DNI: ${coupon.clientDni})` : ''}`,
      `📅 *VÁLIDO HASTA:* ${formatDate(coupon.expiresAt)}`,
      `🔁 *USOS:* ${coupon.usedCount || 0} de ${coupon.maxUses || 1}`,
      coupon.notes ? `📝 *CONDICIONES:* ${coupon.notes}` : null,
      config.address ? `📍 *DIRECCIÓN:* ${config.address}` : null,
      config.phone ? `📞 *CONTACTO:* ${config.phone}` : null,
      `━━━━━━━━━━━━━━━━━━`,
      `_${usesText}_`,
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleSendWhatsApp = async (coupon) => {
    const message = encodeURIComponent(buildShareText(coupon));
    const cleanPhone = (coupon.clientPhone || '').replace(/\D/g, '');
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${message}`
      : `https://wa.me/?text=${message}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        await Share.share({ message: buildShareText(coupon) });
      }
    } catch (e) {
      await Share.share({ message: buildShareText(coupon) });
    }
  };

  const handleSendTelegram = async (coupon) => {
    const message = encodeURIComponent(buildShareText(coupon));
    const url = `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${message}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        await Share.share({ message: buildShareText(coupon) });
      }
    } catch (e) {
      await Share.share({ message: buildShareText(coupon) });
    }
  };

  const handleShareTicketImage = async () => {
    try {
      if (!ticketRef.current) return;
      const uri = await ticketRef.current.capture();
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Enviar imagen del cupón',
        });
      } else {
        Alert.alert('No disponible', 'Tu dispositivo no soporta compartir imágenes directamente.');
      }
    } catch (e) {
      Alert.alert('Error', 'No se pudo generar la imagen del cupón.');
    }
  };

  const handleDownloadTicketImage = async () => {
    try {
      if (!ticketRef.current) return;
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permiso requerido',
          'Habilitá el permiso de galería para descargar el cupón en tu teléfono.'
        );
        return;
      }
      const uri = await ticketRef.current.capture();
      await MediaLibrary.saveToLibraryAsync(uri);
      Alert.alert('Descargado', 'El cupón se guardó como imagen en tu galería.');
    } catch (e) {
      Alert.alert('Error', 'No se pudo guardar la imagen en la galería.');
    }
  };

  const handlePrintOrPdf = async (coupon) => {
    const benefit = formatBenefitText(coupon);
    const tpl = coupon.template || 'CLASSIC';
    const isDark = tpl === 'LUXURY_DARK';
    const bg = isDark ? '#111827' : '#FFFFFF';
    const fg = isDark ? '#F9FAFB' : '#111827';
    const goldOrAccent = isDark ? '#F59E0B' : config.accentColor;
    const headerFg = isDark ? '#111827' : isLightColor(config.accentColor) ? '#111827' : '#FFFFFF';

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: Helvetica, Arial, sans-serif; padding: 24px; background: #fff; }
            .ticket {
              max-width: 440px; margin: 0 auto;
              background: ${bg}; color: ${fg};
              border: ${tpl === 'STUB_BARCODE' ? '3px solid' : '2px dashed'} ${goldOrAccent};
              border-radius: 14px; overflow: hidden;
            }
            .header {
              background: ${goldOrAccent}; color: ${headerFg};
              padding: 18px; text-align: center;
            }
            .biz { font-size: 20px; font-weight: bold; margin: 0; letter-spacing: 1px; }
            .cat { font-size: 12px; opacity: 0.9; margin-top: 4px; }
            .body { padding: 20px; text-align: center; }
            .title { font-size: 12px; font-weight: bold; letter-spacing: 1.5px; opacity: 0.75; }
            .benefit { font-size: 38px; font-weight: 900; color: ${goldOrAccent}; margin: 10px 0; }
            .code {
              display: inline-block; padding: 8px 18px; border-radius: 8px;
              background: ${isDark ? '#1F2937' : '#F3F4F6'};
              border: 1px solid ${goldOrAccent};
              font-size: 19px; font-weight: bold; letter-spacing: 3px; margin: 10px 0;
            }
            .barcode { font-family: monospace; letter-spacing: 2px; font-size: 18px; margin-top: 6px; }
            .meta { text-align: left; font-size: 13px; line-height: 1.6; border-top: 1px dashed #9CA3AF; padding-top: 12px; margin-top: 12px; }
            .footer { padding: 10px; font-size: 11px; text-align: center; opacity: 0.8; border-top: 1px solid #374151; }
          </style>
        </head>
        <body>
          <div class="ticket">
            <div class="header">
              <p class="biz">${tpl === 'GIFT_RIBBON' ? '🎀 ' : ''}${config.businessName}</p>
              <p class="cat">${config.category}</p>
            </div>
            <div class="body">
              <div class="title">${coupon.title}</div>
              <div class="benefit">${benefit}</div>
              <div class="code">${coupon.code}</div>
              ${tpl === 'STUB_BARCODE' ? `<div class="barcode">|||| || ||| |||| | ||| ||||</div>` : ''}
              <div class="meta">
                <div><strong>Titular:</strong> ${coupon.clientName}</div>
                ${coupon.clientDni ? `<div><strong>DNI:</strong> ${coupon.clientDni}</div>` : ''}
                <div><strong>Válido hasta:</strong> ${formatDate(coupon.expiresAt)}</div>
                <div><strong>Usos habilitados:</strong> ${coupon.usedCount || 0} de ${coupon.maxUses || 1}</div>
                ${coupon.notes ? `<div><strong>Condiciones:</strong> ${coupon.notes}</div>` : ''}
              </div>
            </div>
            <div class="footer">
              ${config.address ? `${config.address} • ` : ''}${config.phone || 'Presentar al momento de la compra'}
            </div>
          </div>
        </body>
      </html>
    `;
    try {
      await Print.printAsync({ html });
    } catch (e) {
      Alert.alert('Error de impresión', 'No se pudo abrir el asistente de impresión o PDF.');
    }
  };

  const requestPinForAction = (action) => {
    setPendingAction(action);
    setPinInput('');
    setPinModalVisible(true);
  };

  const confirmPinAction = async () => {
    if (pinInput !== config.pin) {
      Alert.alert('PIN incorrecto', 'La clave de seguridad ingresada no es válida.');
      return;
    }
    setPinModalVisible(false);

    if (!pendingAction) return;

    if (pendingAction.type === 'REDEEM') {
      let resultMessage = 'El cupón quedó marcado como CANJEADO.';
      const updated = coupons.map((c) => {
        if (c.id !== pendingAction.couponId) return c;
        const maxU = c.maxUses || 1;
        const nextUsed = (c.usedCount || 0) + 1;
        const isCompleted = nextUsed >= maxU;
        if (!isCompleted) {
          resultMessage = `Se registró 1 uso (${nextUsed} de ${maxU}). Le quedan ${
            maxU - nextUsed
          } uso(s) disponibles.`;
        }
        return {
          ...c,
          usedCount: nextUsed,
          status: isCompleted ? 'REDEEMED' : 'ACTIVE',
          redeemedAt: new Date().toISOString(),
        };
      });
      await persistCoupons(updated);
      if (selectedCoupon && selectedCoupon.id === pendingAction.couponId) {
        const refreshed = updated.find((item) => item.id === pendingAction.couponId);
        if (refreshed) setSelectedCoupon(refreshed);
      }
      Alert.alert('Validación Exitosa', resultMessage);
    } else if (pendingAction.type === 'CANCEL') {
      const updated = coupons.map((c) =>
        c.id === pendingAction.couponId ? { ...c, status: 'CANCELLED' } : c
      );
      await persistCoupons(updated);
      if (selectedCoupon && selectedCoupon.id === pendingAction.couponId) {
        setSelectedCoupon({ ...selectedCoupon, status: 'CANCELLED' });
      }
      Alert.alert('Cupón Anulado', 'El cupón fue anulado correctamente.');
    } else if (pendingAction.type === 'SAVE_CONFIG') {
      const newCfg = {
        businessName: editBusinessName.trim() || 'MI COMERCIO',
        category: editCategory.trim() || 'Comercio General',
        phone: editPhone.trim(),
        address: editAddress.trim(),
        accentColor: editColor,
        pin: editPin.trim().length >= 4 ? editPin.trim() : '1234',
      };
      setConfig(newCfg);
      await AsyncStorage.setItem(STORAGE_CONFIG, JSON.stringify(newCfg));
      Alert.alert('Guardado', 'La configuración del comercio y el PIN fueron actualizados.');
    }

    setPendingAction(null);
  };

  const getEffectiveStatus = (coupon) => {
    if (coupon.status === 'REDEEMED') return 'REDEEMED';
    if (coupon.status === 'CANCELLED') return 'CANCELLED';
    if (new Date(coupon.expiresAt) < new Date()) return 'EXPIRED';
    return 'ACTIVE';
  };

  const filteredCoupons = coupons.filter((c) => {
    const eff = getEffectiveStatus(c);
    if (statusFilter !== 'ALL' && eff !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.code.toLowerCase().includes(q) ||
      c.clientName.toLowerCase().includes(q) ||
      (c.clientDni && c.clientDni.toLowerCase().includes(q))
    );
  });

  const activeCount = coupons.filter((c) => getEffectiveStatus(c) === 'ACTIVE').length;
  const redeemedCount = coupons.filter((c) => getEffectiveStatus(c) === 'REDEEMED').length;
  const headerTextColor = isLightColor(config.accentColor) ? '#111827' : '#FFFFFF';
  const headerSubColor = isLightColor(config.accentColor) ? '#374151' : '#E5E7EB';

  // Renderizador de los 5 formatos visuales del cupón
  const renderTicketVisual = (coupon) => {
    const tpl = coupon.template || 'CLASSIC';
    const benefit = formatBenefitText(coupon);
    const usesLabel = `Usos: ${coupon.usedCount || 0}/${coupon.maxUses || 1}`;

    // FORMATO 3: LUXURY NEGRO Y ORO
    if (tpl === 'LUXURY_DARK') {
      const gold = '#F59E0B';
      return (
        <View style={[styles.ticketBox, { backgroundColor: '#111827', borderColor: gold }]}>
          <View style={styles.luxRibbonTop}>
            <Text style={styles.luxRibbonText}>🎀 {config.businessName.toUpperCase()}</Text>
            <Text style={styles.luxCatText}>{config.category}</Text>
          </View>
          <View style={styles.ticketBody}>
            <Text style={[styles.ticketTitle, { color: gold }]}>{coupon.title}</Text>
            <Text style={[styles.ticketValue, { color: '#FFFFFF' }]}>{benefit}</Text>
            <View style={[styles.ticketCodeBox, { backgroundColor: '#1F2937', borderColor: gold }]}>
              <Text style={[styles.ticketCodeText, { color: gold }]}>{coupon.code}</Text>
            </View>
            <View style={[styles.ticketMeta, { borderTopColor: '#374151' }]}>
              <Text style={[styles.ticketMetaLine, { color: '#E5E7EB' }]}>
                <Text style={{ fontWeight: 'bold', color: gold }}>Titular: </Text>
                {coupon.clientName}
              </Text>
              {coupon.clientDni ? (
                <Text style={[styles.ticketMetaLine, { color: '#E5E7EB' }]}>
                  <Text style={{ fontWeight: 'bold', color: gold }}>DNI: </Text>
                  {coupon.clientDni}
                </Text>
              ) : null}
              <Text style={[styles.ticketMetaLine, { color: '#E5E7EB' }]}>
                <Text style={{ fontWeight: 'bold', color: gold }}>Vence: </Text>
                {formatDate(coupon.expiresAt)} • {usesLabel}
              </Text>
              {coupon.notes ? (
                <Text style={[styles.ticketMetaLine, { color: '#D1D5DB' }]}>
                  <Text style={{ fontWeight: 'bold', color: gold }}>Condiciones: </Text>
                  {coupon.notes}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={[styles.ticketFooter, { backgroundColor: '#030717', borderTopColor: '#374151' }]}>
            <Text style={[styles.ticketFooterText, { color: '#9CA3AF' }]}>
              {config.address ? `${config.address} • ` : ''}
              {config.phone || 'Gift Voucher Exclusivo'}
            </Text>
          </View>
        </View>
      );
    }

    // FORMATO 4: TICKET TROQUELADO CON CÓDIGO DE BARRAS
    if (tpl === 'STUB_BARCODE') {
      return (
        <View style={[styles.stubOuter, { borderColor: config.accentColor }]}>
          <View style={[styles.stubBanner, { backgroundColor: config.accentColor }]}>
            <Text style={[styles.stubBannerText, { color: headerTextColor }]}>
              {config.businessName.toUpperCase()}
            </Text>
          </View>
          <View style={styles.stubMainRow}>
            <View style={styles.stubLeft}>
              <Text style={styles.stubTitle}>{coupon.title}</Text>
              <Text style={[styles.stubValue, { color: config.accentColor }]}>{benefit}</Text>
              <Text style={styles.stubClient}>Titular: {coupon.clientName}</Text>
              <Text style={styles.stubSmall}>
                Vence: {formatDate(coupon.expiresAt)} • {usesLabel}
              </Text>
              {coupon.notes ? <Text style={styles.stubSmall}>{coupon.notes}</Text> : null}
            </View>
            <View style={styles.stubDivider} />
            <View style={styles.stubRight}>
              <Text style={styles.barcodeLines}>|||| || ||| ||||</Text>
              <Text style={styles.barcodeLines}>||| |||| || |||</Text>
              <Text style={styles.stubCode}>{coupon.code}</Text>
            </View>
          </View>
          <View style={styles.ticketFooter}>
            <Text style={styles.ticketFooterText}>
              {config.address ? `${config.address} • ` : ''}
              {config.phone || config.category}
            </Text>
          </View>
        </View>
      );
    }

    // FORMATO 2: GALA / REGALO CON MOÑO Y SELLO CIRCULAR
    if (tpl === 'GIFT_RIBBON') {
      return (
        <View style={[styles.ticketBox, { borderColor: config.accentColor, borderStyle: 'solid' }]}>
          <View style={[styles.galaTopStrip, { backgroundColor: config.accentColor }]}>
            <Text style={[styles.galaRibbonIcon, { color: headerTextColor }]}>🎀</Text>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.ticketBiz, { color: headerTextColor }]}>
                {config.businessName}
              </Text>
              <Text style={[styles.ticketCat, { color: headerSubColor }]}>{config.category}</Text>
            </View>
            <View style={styles.galaValueCircle}>
              <Text style={styles.galaCircleLabel}>VALOR</Text>
              <Text style={[styles.galaCircleVal, { color: config.accentColor }]}>{benefit}</Text>
            </View>
          </View>
          <View style={styles.ticketBody}>
            <Text style={[styles.galaScriptTitle, { color: config.accentColor }]}>
              {coupon.title}
            </Text>
            <View style={styles.ticketCodeBox}>
              <Text style={styles.ticketCodeText}>{coupon.code}</Text>
            </View>
            <View style={styles.ticketMeta}>
              <Text style={styles.ticketMetaLine}>
                <Text style={{ fontWeight: 'bold' }}>Para: </Text>
                {coupon.clientName} {coupon.clientDni ? `(DNI ${coupon.clientDni})` : ''}
              </Text>
              <Text style={styles.ticketMetaLine}>
                <Text style={{ fontWeight: 'bold' }}>Válido hasta: </Text>
                {formatDate(coupon.expiresAt)} • {usesLabel}
              </Text>
              {coupon.notes ? (
                <Text style={styles.ticketMetaLine}>
                  <Text style={{ fontWeight: 'bold' }}>Detalle: </Text>
                  {coupon.notes}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.ticketFooter}>
            <Text style={styles.ticketFooterText}>
              {config.address ? `${config.address} • ` : ''}
              {config.phone || 'Presentar este voucher en caja'}
            </Text>
          </View>
        </View>
      );
    }

    // FORMATO 5: PROMO MODERNA BICOLOR
    if (tpl === 'MODERN_SPLIT') {
      return (
        <View style={[styles.ticketBox, { borderColor: '#111827', borderStyle: 'solid' }]}>
          <View style={styles.splitRow}>
            <View style={[styles.splitLeft, { backgroundColor: config.accentColor }]}>
              <Text style={[styles.splitBiz, { color: headerTextColor }]}>
                {config.businessName}
              </Text>
              <Text style={[styles.splitBenefit, { color: headerTextColor }]}>{benefit}</Text>
              <Text style={[styles.splitTitle, { color: headerSubColor }]}>{coupon.title}</Text>
            </View>
            <View style={styles.splitRight}>
              <Text style={styles.splitCodeLabel}>CÓDIGO</Text>
              <Text style={styles.splitCode}>{coupon.code}</Text>
              <Text style={styles.splitMeta}>{coupon.clientName}</Text>
              <Text style={styles.splitMeta}>Vence: {formatDate(coupon.expiresAt)}</Text>
              <Text style={styles.splitMeta}>{usesLabel}</Text>
            </View>
          </View>
          {coupon.notes ? (
            <View style={styles.ticketFooter}>
              <Text style={styles.ticketFooterText}>{coupon.notes}</Text>
            </View>
          ) : null}
        </View>
      );
    }

    // FORMATO 1: CLÁSICO (POR DEFECTO)
    return (
      <View style={[styles.ticketBox, { borderColor: config.accentColor }]}>
        <View style={[styles.ticketHeader, { backgroundColor: config.accentColor }]}>
          <Text style={[styles.ticketBiz, { color: headerTextColor }]}>{config.businessName}</Text>
          <Text style={[styles.ticketCat, { color: headerSubColor }]}>{config.category}</Text>
        </View>

        <View style={styles.ticketBody}>
          <Text style={styles.ticketTitle}>{coupon.title}</Text>
          <Text style={[styles.ticketValue, { color: config.accentColor }]}>{benefit}</Text>

          <View style={styles.ticketCodeBox}>
            <Text style={styles.ticketCodeText}>{coupon.code}</Text>
          </View>

          <View style={styles.ticketMeta}>
            <Text style={styles.ticketMetaLine}>
              <Text style={{ fontWeight: 'bold' }}>Titular: </Text>
              {coupon.clientName}
            </Text>
            {coupon.clientDni ? (
              <Text style={styles.ticketMetaLine}>
                <Text style={{ fontWeight: 'bold' }}>DNI: </Text>
                {coupon.clientDni}
              </Text>
            ) : null}
            <Text style={styles.ticketMetaLine}>
              <Text style={{ fontWeight: 'bold' }}>Válido hasta: </Text>
              {formatDate(coupon.expiresAt)} ({usesLabel})
            </Text>
            {coupon.notes ? (
              <Text style={styles.ticketMetaLine}>
                <Text style={{ fontWeight: 'bold' }}>Condiciones: </Text>
                {coupon.notes}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.ticketFooter}>
          <Text style={styles.ticketFooterText}>
            {config.address ? `${config.address} • ` : ''}
            {config.phone || 'Presentar al momento de la compra'}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isLightColor(config.accentColor) ? 'dark-content' : 'light-content'}
        backgroundColor={config.accentColor}
      />

      {/* Encabezado de marca */}
      <View style={[styles.topBar, { backgroundColor: config.accentColor }]}>
        <View>
          <Text style={[styles.topBarTitle, { color: headerTextColor }]}>CUPONERA PRO</Text>
          <Text style={[styles.topBarSub, { color: headerSubColor }]}>
            {config.businessName} • {activeCount} activos / {redeemedCount} canjeados
          </Text>
        </View>
        <View style={styles.brandBadge}>
          <Text style={[styles.brandBadgeText, { color: headerTextColor }]}>EV</Text>
        </View>
      </View>

      {/* Navegación principal */}
      <View style={styles.navRow}>
        <TouchableOpacity
          style={[
            styles.navBtn,
            activeTab === 'create' && { borderBottomColor: config.accentColor, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('create')}
        >
          <Text
            style={[
              styles.navBtnText,
              activeTab === 'create' && { color: '#111827', fontWeight: 'bold' },
            ]}
          >
            + Emitir
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.navBtn,
            activeTab === 'list' && { borderBottomColor: config.accentColor, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('list')}
        >
          <Text
            style={[
              styles.navBtnText,
              activeTab === 'list' && { color: '#111827', fontWeight: 'bold' },
            ]}
          >
            Validar ({coupons.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.navBtn,
            activeTab === 'settings' && {
              borderBottomColor: config.accentColor,
              borderBottomWidth: 3,
            },
          ]}
          onPress={() => setActiveTab('settings')}
        >
          <Text
            style={[
              styles.navBtnText,
              activeTab === 'settings' && { color: '#111827', fontWeight: 'bold' },
            ]}
          >
            Comercio / PIN
          </Text>
        </TouchableOpacity>
      </View>

      {/* PESTAÑA 1: EMITIR CUPÓN */}
      {activeTab === 'create' && (
        <ScrollView style={styles.content} contentContainerStyle={styles.contentPad}>
          <Text style={styles.sectionTitle}>1. Diseño del Cupón / Ticket</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {TICKET_TEMPLATES.map((tpl) => (
              <TouchableOpacity
                key={tpl.id}
                style={[
                  styles.templateChip,
                  templateStyle === tpl.id && {
                    backgroundColor: config.accentColor,
                    borderColor: config.accentColor,
                  },
                ]}
                onPress={() => setTemplateStyle(tpl.id)}
              >
                <Text
                  style={[
                    styles.templateChipText,
                    templateStyle === tpl.id && { color: headerTextColor, fontWeight: 'bold' },
                  ]}
                >
                  {tpl.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.sectionTitle}>2. Tipo de Beneficio</Text>
          <View style={styles.segmentGrid}>
            {[
              { key: 'PERCENT', label: '% Descuento' },
              { key: 'AMOUNT', label: '$ Monto Fijo' },
              { key: 'GIFT', label: '🎁 Gift Card' },
              { key: 'FREE', label: '✨ Sin Cargo / Free' },
            ].map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.segmentBtnHalf,
                  couponType === item.key && {
                    backgroundColor: config.accentColor,
                    borderColor: config.accentColor,
                  },
                ]}
                onPress={() => setCouponType(item.key)}
              >
                <Text
                  style={[
                    styles.segmentText,
                    couponType === item.key && { color: headerTextColor, fontWeight: 'bold' },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>
            {couponType === 'PERCENT'
              ? 'Porcentaje de descuento (%)'
              : couponType === 'FREE'
              ? '¿Qué incluye sin cargo? (opcional, ej: Envío / Café)'
              : 'Valor en pesos ($)'}
          </Text>
          <TextInput
            style={styles.input}
            placeholder={
              couponType === 'PERCENT'
                ? 'Ej: 20'
                : couponType === 'FREE'
                ? 'Dejar vacío para "SIN CARGO" o escribir detalle'
                : 'Ej: 5000'
            }
            keyboardType={couponType === 'FREE' ? 'default' : 'numeric'}
            value={valueInput}
            onChangeText={setValueInput}
          />

          <Text style={styles.label}>Título de la promoción (opcional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Ej: PROMO CLIENTE VIP / REGALO CUMPLEAÑOS"
            value={titleInput}
            onChangeText={setTitleInput}
          />

          <Text style={styles.sectionTitle}>3. Reglas de Uso y Beneficiario (opcional)</Text>

          <View style={styles.twoCol}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.label}>Cantidad de usos</Text>
              <TextInput
                style={styles.input}
                placeholder="1"
                keyboardType="numeric"
                value={maxUsesInput}
                onChangeText={setMaxUsesInput}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Validez (días)</Text>
              <TextInput
                style={styles.input}
                placeholder="30"
                keyboardType="numeric"
                value={validDays}
                onChangeText={setValidDays}
              />
            </View>
          </View>

          <Text style={styles.label}>Nombre y Apellido (opcional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Dejar vacío para cupón al portador"
            value={clientName}
            onChangeText={setClientName}
          />

          <View style={styles.twoCol}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.label}>DNI (opcional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej: 30123456"
                keyboardType="numeric"
                value={clientDni}
                onChangeText={setClientDni}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>WhatsApp (opcional)</Text>
              <TextInput
                style={styles.input}
                placeholder="54911..."
                keyboardType="phone-pad"
                value={clientPhone}
                onChangeText={setClientPhone}
              />
            </View>
          </View>

          <Text style={styles.label}>Condiciones o detalle (opcional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Ej: Válido abonando en efectivo o transferencia"
            value={notes}
            onChangeText={setNotes}
          />

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: config.accentColor }]}
            onPress={handleCreateCoupon}
          >
            <Text style={[styles.primaryBtnText, { color: headerTextColor }]}>
              GENERAR CUPÓN / TICKET
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* PESTAÑA 2: VALIDAR Y LISTADO */}
      {activeTab === 'list' && (
        <View style={styles.content}>
          <View style={styles.searchBox}>
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar por código (CP-...), nombre o DNI..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
              {[
                { key: 'ALL', label: 'Todos' },
                { key: 'ACTIVE', label: 'Activos' },
                { key: 'REDEEMED', label: 'Canjeados' },
                { key: 'CANCELLED', label: 'Anulados' },
              ].map((f) => (
                <TouchableOpacity
                  key={f.key}
                  style={[
                    styles.filterChip,
                    statusFilter === f.key && {
                      backgroundColor: config.accentColor,
                      borderColor: config.accentColor,
                    },
                  ]}
                  onPress={() => setStatusFilter(f.key)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      statusFilter === f.key && { color: headerTextColor, fontWeight: 'bold' },
                    ]}
                  >
                    {f.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <ScrollView contentContainerStyle={styles.contentPad}>
            {filteredCoupons.length === 0 ? (
              <Text style={styles.emptyText}>No hay cupones para mostrar en esta vista.</Text>
            ) : (
              filteredCoupons.map((c) => {
                const eff = getEffectiveStatus(c);
                const badgeColor =
                  eff === 'ACTIVE'
                    ? '#059669'
                    : eff === 'REDEEMED'
                    ? '#2563EB'
                    : eff === 'EXPIRED'
                    ? '#D97706'
                    : '#DC2626';
                const badgeLabel =
                  eff === 'ACTIVE'
                    ? `ACTIVO (${c.usedCount || 0}/${c.maxUses || 1})`
                    : eff === 'REDEEMED'
                    ? 'CANJEADO'
                    : eff === 'EXPIRED'
                    ? 'VENCIDO'
                    : 'ANULADO';

                return (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.couponCard}
                    onPress={() => setSelectedCoupon(c)}
                  >
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardCode}>{c.code}</Text>
                      <View style={[styles.statusBadge, { backgroundColor: badgeColor }]}>
                        <Text style={styles.statusBadgeText}>{badgeLabel}</Text>
                      </View>
                    </View>

                    <Text style={styles.cardBenefit}>{formatBenefitText(c)}</Text>
                    <Text style={styles.cardClient}>
                      Titular: {c.clientName} {c.clientDni ? `• DNI ${c.clientDni}` : ''}
                    </Text>
                    <Text style={styles.cardDate}>Vence: {formatDate(c.expiresAt)}</Text>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      )}

      {/* PESTAÑA 3: CONFIGURACIÓN DEL COMERCIO Y PIN */}
      {activeTab === 'settings' && (
        <ScrollView style={styles.content} contentContainerStyle={styles.contentPad}>
          <Text style={styles.sectionTitle}>Datos del Comercio</Text>

          <Text style={styles.label}>Nombre del Comercio / Marca</Text>
          <TextInput
            style={styles.input}
            value={editBusinessName}
            onChangeText={setEditBusinessName}
          />

          <Text style={styles.label}>Rubro</Text>
          <TextInput style={styles.input} value={editCategory} onChangeText={setEditCategory} />

          <Text style={styles.label}>Teléfono / WhatsApp del local</Text>
          <TextInput
            style={styles.input}
            value={editPhone}
            onChangeText={setEditPhone}
            keyboardType="phone-pad"
          />

          <Text style={styles.label}>Dirección o Ciudad</Text>
          <TextInput style={styles.input} value={editAddress} onChangeText={setEditAddress} />

          <Text style={styles.sectionTitle}>Color de Marca (9 opciones)</Text>
          <View style={styles.colorGrid}>
            {COLOR_PALETTE.map((col) => (
              <TouchableOpacity
                key={col.hex}
                style={[
                  styles.colorDot,
                  { backgroundColor: col.hex },
                  editColor === col.hex && styles.colorDotSelected,
                ]}
                onPress={() => setEditColor(col.hex)}
              />
            ))}
          </View>

          <Text style={styles.sectionTitle}>Seguridad de Canje</Text>
          <Text style={styles.label}>PIN de Administrador (mínimo 4 dígitos)</Text>
          <TextInput
            style={styles.input}
            value={editPin}
            onChangeText={setEditPin}
            keyboardType="numeric"
            maxLength={6}
            secureTextEntry
          />

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: config.accentColor }]}
            onPress={() => requestPinForAction({ type: 'SAVE_CONFIG' })}
          >
            <Text style={[styles.primaryBtnText, { color: headerTextColor }]}>
              GUARDAR CONFIGURACIÓN
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* MODAL VISTA PREVIA DEL TICKET + COMPARTIR / IMPRIMIR / CANJEAR */}
      <Modal visible={!!selectedCoupon} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            {selectedCoupon && (
              <ScrollView>
                {/* Selector rápido de formato también en la vista previa */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: 8 }}
                >
                  {TICKET_TEMPLATES.map((tpl) => (
                    <TouchableOpacity
                      key={tpl.id}
                      style={[
                        styles.templateChipSmall,
                        (selectedCoupon.template || 'CLASSIC') === tpl.id && {
                          backgroundColor: config.accentColor,
                          borderColor: config.accentColor,
                        },
                      ]}
                      onPress={() => {
                        const updatedCoupon = { ...selectedCoupon, template: tpl.id };
                        setSelectedCoupon(updatedCoupon);
                        const updatedList = coupons.map((item) =>
                          item.id === updatedCoupon.id ? updatedCoupon : item
                        );
                        persistCoupons(updatedList);
                      }}
                    >
                      <Text
                        style={[
                          styles.templateChipTextSmall,
                          (selectedCoupon.template || 'CLASSIC') === tpl.id && {
                            color: headerTextColor,
                            fontWeight: 'bold',
                          },
                        ]}
                      >
                        {tpl.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* Ticket capturable como imagen */}
                <ViewShot
                  ref={ticketRef}
                  options={{ format: 'png', quality: 1.0 }}
                  style={styles.ticketCaptureWrapper}
                >
                  {renderTicketVisual(selectedCoupon)}
                </ViewShot>

                {/* Botones de envío directo */}
                <View style={styles.actionGrid}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#16A34A' }]}
                    onPress={() => handleSendWhatsApp(selectedCoupon)}
                  >
                    <Text style={styles.actionBtnText}>WhatsApp</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#0284C7' }]}
                    onPress={() => handleSendTelegram(selectedCoupon)}
                  >
                    <Text style={styles.actionBtnText}>Telegram</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.actionGrid}>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#4B5563' }]}
                    onPress={handleShareTicketImage}
                  >
                    <Text style={styles.actionBtnText}>Enviar Imagen</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#374151' }]}
                    onPress={handleDownloadTicketImage}
                  >
                    <Text style={styles.actionBtnText}>Bajar PNG</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#111827' }]}
                    onPress={() => handlePrintOrPdf(selectedCoupon)}
                  >
                    <Text style={styles.actionBtnText}>Imprimir / PDF</Text>
                  </TouchableOpacity>
                </View>

                {/* Botones de validación con PIN */}
                {getEffectiveStatus(selectedCoupon) === 'ACTIVE' && (
                  <View style={styles.actionGrid}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#059669' }]}
                      onPress={() =>
                        requestPinForAction({ type: 'REDEEM', couponId: selectedCoupon.id })
                      }
                    >
                      <Text style={styles.actionBtnText}>
                        ✓ Validar Uso ({(selectedCoupon.usedCount || 0) + 1}/
                        {selectedCoupon.maxUses || 1})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#DC2626' }]}
                      onPress={() =>
                        requestPinForAction({ type: 'CANCEL', couponId: selectedCoupon.id })
                      }
                    >
                      <Text style={styles.actionBtnText}>✕ Anular</Text>
                    </TouchableOpacity>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.closeModalBtn}
                  onPress={() => setSelectedCoupon(null)}
                >
                  <Text style={styles.closeModalText}>Cerrar Vista</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* MODAL DE CONFIRMACIÓN POR PIN */}
      <Modal visible={pinModalVisible} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.pinBox}>
            <Text style={styles.pinTitle}>Seguridad de Comercio</Text>
            <Text style={styles.pinSub}>Ingresá tu PIN para autorizar esta operación</Text>
            <TextInput
              style={styles.pinInput}
              placeholder="••••"
              keyboardType="numeric"
              secureTextEntry
              maxLength={6}
              value={pinInput}
              onChangeText={setPinInput}
              autoFocus
            />
            <View style={styles.actionGrid}>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#6B7280' }]}
                onPress={() => setPinModalVisible(false)}
              >
                <Text style={styles.actionBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#111827' }]}
                onPress={confirmPinAction}
              >
                <Text style={styles.actionBtnText}>Confirmar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  topBar: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  topBarSub: {
    fontSize: 12,
    marginTop: 2,
  },
  brandBadge: {
    backgroundColor: 'rgba(0,0,0,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  brandBadgeText: {
    fontWeight: 'bold',
    fontSize: 13,
  },
  navRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  navBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  navBtnText: {
    fontSize: 14,
    color: '#4B5563',
  },
  content: {
    flex: 1,
  },
  contentPad: {
    padding: 16,
    paddingBottom: 110,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
    marginTop: 12,
    marginBottom: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 4,
    marginTop: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111827',
  },
  twoCol: {
    flexDirection: 'row',
  },
  templateChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    marginRight: 8,
  },
  templateChipText: {
    fontSize: 13,
    color: '#374151',
  },
  templateChipSmall: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
    marginRight: 6,
  },
  templateChipTextSmall: {
    fontSize: 11,
    color: '#374151',
  },
  segmentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  segmentBtnHalf: {
    width: '48.5%',
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  segmentText: {
    fontSize: 13,
    color: '#374151',
  },
  primaryBtn: {
    marginTop: 22,
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontWeight: 'bold',
    fontSize: 15,
    letterSpacing: 0.5,
  },
  searchBox: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  searchInput: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    marginRight: 8,
    backgroundColor: '#FFFFFF',
  },
  filterChipText: {
    fontSize: 12,
    color: '#374151',
  },
  emptyText: {
    textAlign: 'center',
    color: '#6B7280',
    marginTop: 40,
    fontSize: 14,
  },
  couponCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardCode: {
    fontSize: 15,
    fontWeight: 'bold',
    letterSpacing: 1,
    color: '#111827',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  cardBenefit: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#111827',
    marginVertical: 4,
  },
  cardClient: {
    fontSize: 13,
    color: '#374151',
  },
  cardDate: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginVertical: 8,
  },
  colorDot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginRight: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  colorDotSelected: {
    borderWidth: 3.5,
    borderColor: '#111827',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 14,
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    maxHeight: '94%',
  },
  ticketCaptureWrapper: {
    backgroundColor: '#FFFFFF',
    padding: 4,
  },
  // Estilos Formato 1 (Clásico) y base
  ticketBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  ticketHeader: {
    padding: 14,
    alignItems: 'center',
  },
  ticketBiz: {
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  ticketCat: {
    fontSize: 12,
    marginTop: 2,
  },
  ticketBody: {
    padding: 16,
    alignItems: 'center',
  },
  ticketTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#6B7280',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  ticketValue: {
    fontSize: 32,
    fontWeight: 'bold',
    marginVertical: 8,
    textAlign: 'center',
  },
  ticketCodeBox: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    marginVertical: 6,
  },
  ticketCodeText: {
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 2,
    color: '#111827',
  },
  ticketMeta: {
    width: '100%',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  ticketMetaLine: {
    fontSize: 13,
    color: '#374151',
    marginBottom: 3,
  },
  ticketFooter: {
    backgroundColor: '#F9FAFB',
    padding: 9,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  ticketFooterText: {
    fontSize: 11,
    color: '#6B7280',
    textAlign: 'center',
  },
  // Estilos Formato 2 (Gala / Regalo)
  galaTopStrip: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  galaRibbonIcon: {
    fontSize: 28,
  },
  galaValueCircle: {
    backgroundColor: '#FFFFFF',
    borderRadius: 32,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
  },
  galaCircleLabel: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#6B7280',
  },
  galaCircleVal: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  galaScriptTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginBottom: 6,
    textAlign: 'center',
  },
  // Estilos Formato 3 (Luxury Dark)
  luxRibbonTop: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F59E0B',
    alignItems: 'center',
  },
  luxRibbonText: {
    color: '#F59E0B',
    fontSize: 18,
    fontWeight: 'bold',
    letterSpacing: 1.5,
  },
  luxCatText: {
    color: '#9CA3AF',
    fontSize: 11,
    marginTop: 2,
  },
  // Estilos Formato 4 (Ticket Troquelado)
  stubOuter: {
    borderWidth: 2,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  stubBanner: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  stubBannerText: {
    fontWeight: 'bold',
    fontSize: 15,
    letterSpacing: 1,
  },
  stubMainRow: {
    flexDirection: 'row',
    padding: 12,
    alignItems: 'center',
  },
  stubLeft: {
    flex: 2,
    paddingRight: 8,
  },
  stubTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#6B7280',
  },
  stubValue: {
    fontSize: 26,
    fontWeight: 'bold',
    marginVertical: 4,
  },
  stubClient: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#111827',
  },
  stubSmall: {
    fontSize: 11,
    color: '#4B5563',
    marginTop: 2,
  },
  stubDivider: {
    width: 1,
    height: '90%',
    borderLeftWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#9CA3AF',
    marginHorizontal: 8,
  },
  stubRight: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barcodeLines: {
    fontSize: 13,
    fontWeight: 'bold',
    letterSpacing: 1,
    color: '#111827',
  },
  stubCode: {
    fontSize: 11,
    fontWeight: 'bold',
    marginTop: 4,
    color: '#111827',
  },
  // Estilos Formato 5 (Promo Moderna Split)
  splitRow: {
    flexDirection: 'row',
  },
  splitLeft: {
    flex: 1.2,
    padding: 14,
    justifyContent: 'center',
  },
  splitBiz: {
    fontSize: 12,
    fontWeight: 'bold',
    opacity: 0.9,
  },
  splitBenefit: {
    fontSize: 26,
    fontWeight: 'bold',
    marginVertical: 6,
  },
  splitTitle: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  splitRight: {
    flex: 1,
    padding: 12,
    backgroundColor: '#111827',
    justifyContent: 'center',
  },
  splitCodeLabel: {
    color: '#9CA3AF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  splitCode: {
    color: '#F59E0B',
    fontSize: 15,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginVertical: 4,
  },
  splitMeta: {
    color: '#E5E7EB',
    fontSize: 11,
    marginTop: 2,
  },
  actionGrid: {
    flexDirection: 'row',
    marginTop: 10,
    justifyContent: 'space-between',
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 3,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 12,
  },
  closeModalBtn: {
    marginTop: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  closeModalText: {
    color: '#4B5563',
    fontWeight: 'bold',
    fontSize: 14,
  },
  pinBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
  },
  pinTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#111827',
    textAlign: 'center',
  },
  pinSub: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  pinInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    fontSize: 22,
    textAlign: 'center',
    paddingVertical: 10,
    letterSpacing: 8,
    marginBottom: 8,
  },
});
