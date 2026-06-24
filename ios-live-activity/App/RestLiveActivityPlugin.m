#import <Foundation/Foundation.h>
#import <Capacitor/Capacitor.h>

// Capacitor가 'RestLiveActivity' 이름으로 JS에서 호출할 수 있게 등록한다.
// registerPlugin<RestLiveActivityPlugin>('RestLiveActivity') 와 이름이 일치해야 한다.
// 이 파일은 App 타깃에 추가한다.
CAP_PLUGIN(RestLiveActivityPlugin, "RestLiveActivity",
    CAP_PLUGIN_METHOD(start, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(stop, CAPPluginReturnPromise);
)
