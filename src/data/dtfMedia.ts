import printerFilmImg from '../assets/images/dtf_printer_film_1797698359139.jpg';
import adhesivePowderImg from '../assets/images/dtf_adhesive_powder_1797698359365.jpg';
import curingOvenImg from '../assets/images/dtf_curing_oven_1797698359787.jpg';
import heatPressImg from '../assets/images/dtf_heat_press_1797698360875.jpg';
import coldPeelImg from '../assets/images/dtf_cold_peel_1797698360997.jpg';
import finishedGarmentImg from '../assets/images/dtf_finished_garment_1797698362021.jpg';
import stepUploadDesignImg from '../assets/images/step_upload_design_1797704756244.jpg';
import stepFitTshirtImg from '../assets/images/step_fit_tshirt_1797704755705.jpg';
import stepOrderConfirmImg from '../assets/images/step_order_confirm_1797704754704.jpg';
import stepMasterReviewImg from '../assets/images/step_master_review_1797704756435.jpg';
import stepPackShippingImg from '../assets/images/step_pack_shipping_1797704756124.jpg';

export interface DtfProcessMedia {
  id: string;
  src: string;
  label: string;
  step: string;
}

export const DTF_PROCESS_LEFT: DtfProcessMedia[] = [
  { id: 'print', src: printerFilmImg, label: 'Друк плівки', step: '01' },
  { id: 'powder', src: adhesivePowderImg, label: 'Клей-пудра', step: '02' },
  { id: 'cure', src: curingOvenImg, label: 'Сушка', step: '03' },
];

export const DTF_PROCESS_RIGHT: DtfProcessMedia[] = [
  { id: 'press', src: heatPressImg, label: 'Термопрес', step: '04' },
  { id: 'peel', src: coldPeelImg, label: 'Зняття плівки', step: '05' },
  { id: 'finish', src: finishedGarmentImg, label: 'Готовий виріб', step: '06' },
];

export const DTF_MEDIA = {
  printerFilm: printerFilmImg,
  adhesivePowder: adhesivePowderImg,
  curingOven: curingOvenImg,
  heatPress: heatPressImg,
  coldPeel: coldPeelImg,
  finishedGarment: finishedGarmentImg,
  stepUploadDesign: stepUploadDesignImg,
  stepFitTshirt: stepFitTshirtImg,
  stepOrderConfirm: stepOrderConfirmImg,
  stepMasterReview: stepMasterReviewImg,
  stepPackShipping: stepPackShippingImg,
};
