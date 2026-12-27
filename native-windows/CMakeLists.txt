cmake_minimum_required(VERSION 3.20)
project(DesktopVisualEnhanceOverlay VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(MSVC)
    add_compile_options(/W4 /WX- /MP /permissive- /Zc:preprocessor)
    add_compile_definitions(UNICODE _UNICODE NOMINMAX WIN32_LEAN_AND_MEAN)
endif()

# Source files
set(SOURCES
    src/main.cpp
    src/App.cpp
    src/CaptureManager.cpp
    src/D3D11Renderer.cpp
    src/ShaderPipeline.cpp
    src/OverlayWindow.cpp
    src/HotkeyManager.cpp
    src/ProfileManager.cpp
    src/Profiler.cpp
    src/ControlChannel.cpp
    src/WgcWindowCapture.cpp  # remote-desktop fix: single-window capture (additive)
)

set(HEADERS
    include/App.h
    include/Types.h
    include/CaptureManager.h
    include/D3D11Renderer.h
    include/ShaderPipeline.h
    include/OverlayWindow.h
    include/HotkeyManager.h
    include/ProfileManager.h
    include/Profiler.h
    include/ControlChannel.h
    include/WgcWindowCapture.h  # remote-desktop fix (additive)
)

# Shader-agreement checks (configure time, no extra tooling):
# the engine has TWO copies of the shaders — embedded strings in
# src/ShaderPipeline.cpp and on-disk files in shaders/ (copied next to the
# exe at build time). They must agree on the constant-buffer layout and on
# the HDR linear-to-sRGB path, or one path silently renders wrong. The
# checks below fail the configure if either side loses the shared pieces.
# (A third copy used to live at repo-root shaders/; it drifted stale and
# was deleted. build.bat copies the built shaders back into
# native-windows/shaders — the canonical source folder — not the root.)
if(EXISTS ${CMAKE_CURRENT_SOURCE_DIR}/../shaders)
    message(WARNING "Stale repo-root shaders/ exists; the canonical shaders are native-windows/shaders/ — delete the root copy.")
endif()
file(READ ${CMAKE_CURRENT_SOURCE_DIR}/src/ShaderPipeline.cpp SHADER_PIPELINE_SRC)
foreach(_marker LinearToSRGB g_SourceIsLinear g_ReservedLut0)
    string(FIND "${SHADER_PIPELINE_SRC}" "${_marker}" _pos)
    if(_pos EQUAL -1)
        message(FATAL_ERROR "Shader drift: src/ShaderPipeline.cpp is missing '${_marker}' — embedded and on-disk shaders disagree. Fix the embedded copy before building.")
    endif()
endforeach()
file(READ ${CMAKE_CURRENT_SOURCE_DIR}/shaders/ColorGradingPS.hlsl COLOR_PS_SRC)
foreach(_marker LinearToSRGB g_SourceIsLinear)
    string(FIND "${COLOR_PS_SRC}" "${_marker}" _pos)
    if(_pos EQUAL -1)
        message(FATAL_ERROR "Shader drift: shaders/ColorGradingPS.hlsl is missing '${_marker}' — embedded and on-disk shaders disagree.")
    endif()
endforeach()
file(READ ${CMAKE_CURRENT_SOURCE_DIR}/shaders/Common.hlsli COMMON_HLSLI_SRC)
string(FIND "${COMMON_HLSLI_SRC}" "g_SourceIsLinear" _pos)
if(_pos EQUAL -1)
    message(FATAL_ERROR "Shader drift: shaders/Common.hlsli is missing 'g_SourceIsLinear'.")
endif()

add_executable(DesktopVisualEnhanceOverlay WIN32 ${SOURCES} ${HEADERS})

target_include_directories(DesktopVisualEnhanceOverlay PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

# Link Windows graphics and system libraries
target_link_libraries(DesktopVisualEnhanceOverlay PRIVATE
    d3d11
    dxgi
    d3dcompiler
    dxguid
    dwmapi
    user32
    gdi32
    shell32
    windowsapp  # C++/WinRT activation (Windows.Graphics.Capture) - remote-desktop fix
)

# Custom post-build step to copy HLSL shaders to output directory
add_custom_command(TARGET DesktopVisualEnhanceOverlay POST_BUILD
    COMMAND ${CMAKE_COMMAND} -E make_directory $<TARGET_FILE_DIR:DesktopVisualEnhanceOverlay>/shaders
    COMMAND ${CMAKE_COMMAND} -E copy_directory
        ${CMAKE_CURRENT_SOURCE_DIR}/shaders
        $<TARGET_FILE_DIR:DesktopVisualEnhanceOverlay>/shaders
    # The engine loads config/default_profiles.json from beside the exe;
    # copy it too, so an exe run straight from the build output uses the
    # shipped profiles instead of silently falling back to built-ins.
    COMMAND ${CMAKE_COMMAND} -E make_directory $<TARGET_FILE_DIR:DesktopVisualEnhanceOverlay>/config
    COMMAND ${CMAKE_COMMAND} -E copy_directory
        ${CMAKE_CURRENT_SOURCE_DIR}/config
        $<TARGET_FILE_DIR:DesktopVisualEnhanceOverlay>/config
)
