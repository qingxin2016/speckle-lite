import {
  ObjectLayers,
  SelectionExtension,
  type SelectionEvent,
} from '@speckle/viewer';
import { Object3D, Box3, Vector3 } from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

export class ExtendedSelection extends SelectionExtension {
  /** This object will recieve the TransformControls translation */
  private dummyAnchor: Object3D = new Object3D();
  /** Stock three.js gizmo */
  private transformControls!: TransformControls;
  private lastGizmoTranslation: Vector3 = new Vector3();

  public init() {
    /** We set the layers to PROPS so that the viewer regular pipeline ignores it */
    this.dummyAnchor.layers.set(ObjectLayers.PROPS);
    this.viewer.getRenderer().scene.add(this.dummyAnchor);
    this.initGizmo();
  }

  public selectObjects(ids: Array<string>, multiSelect = false) {
    super.selectObjects(ids, multiSelect);
    this.updateGizmo(ids.length ? true : false);
  }

  protected onObjectClicked(selection: SelectionEvent) {
    /** 测试信息：输出点击事件 */
    console.log('=== 模型点击事件 ===');
    
    if (selection && selection.hits && selection.hits.length > 0) {
      
      // 获取唯一的模型ID
      const modelIds = new Set(selection.hits.map(hit => hit.node?.model?.id) || []);
      console.log('🎯 点击的模型对象ID:', Array.from(modelIds));
      console.log('   └─ 点击命中数量:', selection.hits.length, '个');
      
      /** Do whatever the base extension is doing */
      super.onObjectClicked(selection);
      
    } else {
      console.log('❌ 未选中任何对象（点击了空白区域）');
      
      /** 主动清除选择 */
      this.clearSelection();
    }
    
    /** 测试信息：输出当前选中的对象列表 */
    const renderIds = Object.keys(this.selectionRvs).map(k => this.selectionRvs[k]?.renderData.id);
    console.log('   └─ 当前选中数量:', renderIds.length, '个');
    console.log('==================');
    
    /** Update the anchor and gizmo location - 检查是否有实际选中的对象 */
    const hasSelection = selection && selection.hits && selection.hits.length > 0;
    this.updateGizmo(hasSelection);
  }

  private initGizmo() {
    const camera = this.viewer.getRenderer().renderingCamera;
    if (!camera) {
      console.error('无法获取渲染相机');
      return;
    }
    
    /** Create a new TransformControls gizmo */
    this.transformControls = new TransformControls(
      camera,
      this.viewer.getRenderer().renderer.domElement
    );
    
    /** Set the transform mode to translate */
    this.transformControls.setMode('translate');
    
    /** Set the gizmo size to be more visible */
    this.transformControls.size = 1.0;
    
    /** Ensure the gizmo is visible */
    (this.transformControls as any).visible = true;

    /** These are the TransformControls events */
    this.transformControls.addEventListener('change', () => {
      /** We request a render each time we interact with the gizmo */
      this.viewer.requestRender();
    });
    this.transformControls.addEventListener('dragging-changed', (event) => {
      /** When we start dragging the gizmo, we disable the camera controls
       *  and re-enable them once we're done
       */
      const val = !!event.value;
      if (val) {
        this.cameraProvider.enabled = !val;
      } else {
        setTimeout(() => {
          this.cameraProvider.enabled = !val;
        }, 100);
      }
    });
    this.transformControls.addEventListener(
      'objectChange',
      this.onAnchorChanged.bind(this)
    );

    /** Add the gizmo helper to the scene (Three.js r169+) */
    // In newer versions, TransformControls is no longer an Object3D subclass
    // We need to use getHelper() to get the visual representation
    try {
      const helper = (this.transformControls as any).getHelper?.();
      if (helper) {
        console.log('📦 使用 getHelper() 添加 gizmo');
        this.viewer.getRenderer().scene.add(helper);
        helper.visible = true;
      } else {
        console.log('📦 直接添加 TransformControls（旧版本）');
        // Fallback for older versions - TransformControls might still be Object3D
        const controlsObj = this.transformControls as any;
        if (controlsObj.isObject3D !== false) {
          this.viewer.getRenderer().scene.add(controlsObj);
        }
      }
      console.log('✅ TransformControls (gizmo) 初始化完成');
      console.log('   模式:', this.transformControls.mode);
      console.log('   大小:', this.transformControls.size);
    } catch (e) {
      console.error('❌ 添加 gizmo 到场景失败:', e);
    }
  }

  /** This positions the anchor and gizmo to the center of the selected objects
   *  bounds. Note that a single selection might yield multiple individual objects
   *  to getting selected
   */
  private updateGizmo(attach: boolean) {
    const box = new Box3();
    for (const k in this.selectionRvs) {
      const rv = this.selectionRvs[k];
      if (!rv) continue;
      const batchObject = this.viewer.getRenderer().getObject(rv);
      if (!batchObject) continue;
      box.union(batchObject.aabb);
    }
    const center = box.getCenter(new Vector3());
    this.dummyAnchor.position.copy(center);
    this.lastGizmoTranslation.copy(this.dummyAnchor.position);
    
    if (attach) {
      this.transformControls.attach(this.dummyAnchor);
      (this.transformControls as any).visible = true;
      console.log('📍 Gizmo 已附加到对象，位置:', center);
      this.viewer.requestRender();
    } else {
      this.transformControls.detach();
      (this.transformControls as any).visible = false;
      console.log('🔌 Gizmo 已分离');
    }
  }

  /** This is where the transformation gets applied */
  private onAnchorChanged() {
    for (const k in this.selectionRvs) {
      const rv = this.selectionRvs[k];
      if (!rv) continue;
      const batchObject = this.viewer.getRenderer().getObject(rv);
      /** Only objects of type mesh can have batch objects.
       *  Lines and points do not
       */
      if (!batchObject) continue;
      
      /** This is where we moved the gizmo to */
      const anchorPos = new Vector3().copy(this.dummyAnchor.position);
      const anchorPosDelta = anchorPos.sub(this.lastGizmoTranslation);
      const newTranslation = anchorPosDelta.add(batchObject.translation);
      
      /** Apply the transformation */
      batchObject.transformTRS(
        newTranslation,
        undefined,
        undefined,
        undefined
      );
    }
    
    this.lastGizmoTranslation.copy(this.dummyAnchor.position);
  }
}
